from flask import Flask, render_template, request, jsonify, redirect, url_for, send_from_directory
import requests
import os
from werkzeug.utils import secure_filename
import json
from datetime import datetime, timedelta
import mimetypes
import base64
from dotenv import load_dotenv

# 환경변수 로드
load_dotenv()

app = Flask(__name__)
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'dev-secret-key-change-in-production')
app.config['UPLOAD_FOLDER'] = 'static/uploads'
app.config['DATA_FILE'] = 'data.json'
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024  # 16MB max file size

# Ensure upload directory exists
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)

# Allowed file extensions
ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif', 'webp'}

def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

# n8n webhook URL
N8N_WEBHOOK_URL = os.environ.get('N8N_WEBHOOK_URL', 'https://sijinn8n.app.n8n.cloud/webhook/4dd8a686-62b5-4952-959a-54b50d5003b7')

def get_today_str():
    return datetime.now().strftime('%Y-%m-%d')

# 데이터 파일 로드/저장 유틸
def load_data():
    if not os.path.exists(app.config['DATA_FILE']):
        initial = {
            'goals': {
                'daily_calorie_goal': 1750,
                'protein_goal': 120,
                'fat_goal': 45,
                'carbs_goal': 200,
            },
            'days': {}
        }
        with open(app.config['DATA_FILE'], 'w', encoding='utf-8') as f:
            json.dump(initial, f, ensure_ascii=False, indent=2)
        return initial
    with open(app.config['DATA_FILE'], 'r', encoding='utf-8') as f:
        return json.load(f)

def save_data(data):
    with open(app.config['DATA_FILE'], 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

def ensure_day(data, date_str):
    if 'days' not in data:
        data['days'] = {}
    if date_str not in data['days']:
        data['days'][date_str] = {
            'meals': {
                'breakfast': [],
                'lunch': [],
                'dinner': []
            }
        }
    return data['days'][date_str]

def compute_totals(day):
    totals = {
        'calories': 0,
        'protein': 0,
        'fat': 0,
        'carbs': 0
    }
    for meal_type in ['breakfast', 'lunch', 'dinner']:
        for item in day['meals'].get(meal_type, []):
            totals['calories'] += item.get('calories', 0)
            totals['protein'] += item.get('protein', 0)
            totals['fat'] += item.get('fat', 0)
            totals['carbs'] += item.get('carbs', 0)
    return totals

@app.route('/')
def index():
    data = load_data()
    # 초기 렌더링에 목표값만 넘기고, 상세 일자 데이터는 프론트에서 /day API로 조회
    return render_template('index.html', user_data=data.get('goals', {}))

@app.route('/uploads/<filename>')
def uploaded_file(filename):
    return send_from_directory(app.config['UPLOAD_FOLDER'], filename)

@app.route('/day', methods=['GET'])
def get_day():
    date_str = request.args.get('date') or get_today_str()
    data = load_data()
    day = ensure_day(data, date_str)
    totals = compute_totals(day)
    response = {
        'date': date_str,
        'goals': data['goals'],
        'meals': day['meals'],
        'totals': totals
    }
    return jsonify({'success': True, 'day': response})

@app.route('/upload', methods=['POST'])
def upload_file():
    if 'file' not in request.files:
        return jsonify({'error': 'No file selected'}), 400
    
    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'No file selected'}), 400
    
    if file and allowed_file(file.filename):
        # 한글 파일명 문제 해결을 위해 타임스탬프 기반 안전한 파일명 생성
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        file_extension = os.path.splitext(file.filename)[1].lower()
        
        # secure_filename으로 처리된 파일명
        safe_original = secure_filename(file.filename)
        
        # 한글이 제거되어 빈 문자열이거나 확장자만 남은 경우 처리
        if not safe_original or safe_original == file_extension:
            filename = f"{timestamp}_image{file_extension}"
        else:
            filename = f"{timestamp}_{safe_original}"
            
        filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
        file.save(filepath)
        
        print(f"Original filename: {file.filename}")
        print(f"Saved as: {filename}")
        
        return jsonify({
            'success': True,
            'filename': filename,
            'message': 'File uploaded successfully'
        })
    
    return jsonify({'error': 'Invalid file type'}), 400

@app.route('/analyze', methods=['POST'])
def analyze_image():
    data = request.get_json()
    filename = data.get('filename')
    
    if not filename:
        return jsonify({'error': 'No filename provided'}), 400
    
    filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    
    if not os.path.exists(filepath):
        return jsonify({'error': 'File not found'}), 404
    
    try:
        # 이미지 파일을 base64로 인코딩
        with open(filepath, 'rb') as f:
            image_data = f.read()
            image_base64 = base64.b64encode(image_data).decode('utf-8')
        
        # 이미지 파일의 MIME 타입 감지
        mime_type, _ = mimetypes.guess_type(filepath)
        if not mime_type or not mime_type.startswith('image/'):
            mime_type = 'image/jpeg'  # 기본값
        
        # n8n 웹훅으로 JSON 데이터 전송
        payload = {
            'filename': filename,
            'image_base64': image_base64,
            'mime_type': mime_type,
            'timestamp': datetime.now().isoformat()
        }
        
        headers = {'Content-Type': 'application/json'}
        
        print(f"\n=== WEBHOOK REQUEST ===")
        print(f"URL: {N8N_WEBHOOK_URL}")
        print(f"Headers: {headers}")
        print(f"Payload keys: {list(payload.keys())}")
        print(f"Filename: {filename}")
        print(f"MIME Type: {mime_type}")
        print(f"Image Base64 Length: {len(image_base64)} characters")
        print(f"Timestamp: {payload['timestamp']}")
        print(f"========================\n")
        
        # 타임아웃 설정 및 요청 전송
        response = requests.post(
            N8N_WEBHOOK_URL, 
            json=payload,
            headers=headers,
            timeout=30  # 30초 타임아웃
        )
        
        print(f"\n=== WEBHOOK RESPONSE ===")
        print(f"Status Code: {response.status_code}")
        print(f"Headers: {dict(response.headers)}")
        print(f"Response Text (full): {response.text}")
        print(f"Response Length: {len(response.text)} characters")
        print(f"========================\n")
        
        if response.status_code == 200:
            try:
                # AI 분석 결과 처리
                print(f"Attempting to parse JSON response...")
                ai_result = response.json()
                print(f"Successfully parsed JSON. Keys: {list(ai_result.keys()) if isinstance(ai_result, dict) else 'Not a dict'}")
                
                # 받은 데이터 구조에 맞게 변환 (n8n output 형태)
                if 'output' in ai_result and 'items' in ai_result['output']:
                    # n8n output.items 형태
                    foods_data = ai_result['output']['items']
                elif 'foods' in ai_result:
                    # 기존 foods 형태
                    foods_data = ai_result['foods']
                else:
                    foods_data = []
                
                if foods_data:
                    processed_foods = []
                    total_calories = 0
                    total_protein = 0
                    total_carbs = 0
                    total_fat = 0
                    
                    for food in foods_data:
                        processed_food = {
                            'name': food.get('name', 'Unknown'),
                            'portion': food.get('portion_g', 0),
                            'calories': food.get('calories_kcal', 0),
                            'protein': food.get('protein_g', 0),
                            'carbs': food.get('carbs_g', 0),
                            'fat': food.get('fat_g', 0),
                            'method': food.get('method', ''),
                            'dietFit': food.get('dietFit', []),
                            'note': food.get('note', ''),
                            'tip': food.get('tip', '')
                        }
                        processed_foods.append(processed_food)
                        
                        total_calories += processed_food['calories']
                        total_protein += processed_food['protein']
                        total_carbs += processed_food['carbs']
                        total_fat += processed_food['fat']
                    
                    # 처리된 결과 반환
                    processed_result = {
                        'foods': processed_foods,
                        'totals': {
                            'calories': total_calories,
                            'protein': total_protein,
                            'carbs': total_carbs,
                            'fat': total_fat
                        },
                        'mealSummary': ai_result.get('mealSummary', {})
                    }
                    
                    return jsonify({
                        'success': True,
                        'analysis': processed_result
                    })
                else:
                    # 기존 형식 처리
                    return jsonify({
                        'success': True,
                        'analysis': ai_result
                    })
                    
            except ValueError as e:
                # JSON이 아닌 경우 기본 데이터로 처리
                print(f"JSON parsing failed: {e}")
                print(f"Response content type: {response.headers.get('content-type', 'Unknown')}")
                print(f"Response text preview: {response.text[:500]}...")
                return jsonify({
                    'success': True,
                    'analysis': {
                        'foods': [{
                            'name': '분석된 음식',
                            'portion': 100,
                            'calories': 300,
                            'protein': 20,
                            'carbs': 30,
                            'fat': 10,
                            'method': '기타',
                            'dietFit': [],
                            'note': '분석 결과를 가져올 수 없습니다.',
                            'tip': '수동으로 입력해주세요.'
                        }],
                        'totals': {
                            'calories': 300,
                            'protein': 20,
                            'carbs': 30,
                            'fat': 10
                        },
                        'mealSummary': {
                            'quality': '일반적인 식사',
                            'overallTip': '영양소 균형을 위해 다양한 음식을 섭취하세요.'
                        }
                    }
                })
        else:
            return jsonify({
                'error': f'Webhook failed: {response.status_code}',
                'response': response.text[:500]
            }), 500
            
    except requests.exceptions.Timeout:
        return jsonify({'error': 'Webhook timeout - n8n 서버 응답이 지연됩니다.'}), 500
    except requests.exceptions.ConnectionError:
        return jsonify({'error': 'Webhook connection error - n8n 서버에 연결할 수 없습니다.'}), 500
    except Exception as e:
        return jsonify({'error': f'Unexpected error: {str(e)}'}), 500

@app.route('/add_meal', methods=['POST'])
def add_meal():
    try:
        print(f"\n=== ADD MEAL REQUEST ===")
        payload = request.get_json() or {}
        print(f"Payload: {payload}")
        
        meal_data = payload.get('meal')
        date_str = payload.get('date') or get_today_str()
        meal_type = payload.get('meal_type') or 'breakfast'
        
        print(f"Date: {date_str}")
        print(f"Meal type: {meal_type}")
        print(f"Meal data: {meal_data}")

        if not meal_data:
            print("ERROR: No meal data provided")
            return jsonify({'error': 'No meal data provided'}), 400

        if meal_type not in ['breakfast', 'lunch', 'dinner']:
            print(f"ERROR: Invalid meal_type: {meal_type}")
            return jsonify({'error': 'Invalid meal_type'}), 400

        print("Loading data...")
        data = load_data()
        print(f"Loaded data keys: {list(data.keys())}")
        
        print("Ensuring day...")
        day = ensure_day(data, date_str)
        print(f"Day meals: {day['meals']}")

        item = {
            'name': meal_data.get('name', 'Unknown'),
            'calories': meal_data.get('calories', 0),
            'protein': meal_data.get('protein', 0),
            'fat': meal_data.get('fat', 0),
            'carbs': meal_data.get('carbs', 0),
            'filename': meal_data.get('filename'),
            'foods': meal_data.get('foods', []),
            'timestamp': datetime.now().isoformat()
        }
        print(f"Created item: {item}")
        
        print(f"Adding to {meal_type}...")
        day['meals'][meal_type].append(item)
        print(f"Day meals after add: {day['meals']}")

        print("Saving data...")
        save_data(data)
        print("Data saved successfully")

        print("Computing totals...")
        totals = compute_totals(day)
        print(f"Totals: {totals}")
        
        result = {
            'success': True,
            'day': {
                'date': date_str,
                'goals': data['goals'],
                'meals': day['meals'],
                'totals': totals
            }
        }
        print(f"Returning result: {result}")
        print("========================\n")
        
        return jsonify(result)
        
    except Exception as e:
        print(f"\n=== ADD MEAL ERROR ===")
        print(f"Error: {str(e)}")
        print(f"Error type: {type(e)}")
        import traceback
        print(f"Traceback: {traceback.format_exc()}")
        print("=====================\n")
        return jsonify({'error': f'Server error: {str(e)}'}), 500

@app.route('/reset_day', methods=['POST'])
def reset_day():
    payload = request.get_json() or {}
    date_str = payload.get('date') or get_today_str()

    data = load_data()
    day = ensure_day(data, date_str)
    day['meals'] = {
        'breakfast': [],
        'lunch': [],
        'dinner': []
    }
    save_data(data)

    return jsonify({
        'success': True,
        'day': {
            'date': date_str,
            'goals': data['goals'],
            'meals': day['meals'],
            'totals': compute_totals(day)
        }
    })

@app.route('/update_goals', methods=['POST'])
def update_goals():
    payload = request.get_json() or {}
    data = load_data()

    if 'daily_calorie_goal' in payload:
        data['goals']['daily_calorie_goal'] = payload['daily_calorie_goal']
    if 'protein_goal' in payload:
        data['goals']['protein_goal'] = payload['protein_goal']
    if 'fat_goal' in payload:
        data['goals']['fat_goal'] = payload['fat_goal']
    if 'carbs_goal' in payload:
        data['goals']['carbs_goal'] = payload['carbs_goal']

    save_data(data)

    return jsonify({
        'success': True,
        'goals': data['goals']
    })

@app.route('/delete_meal', methods=['POST'])
def delete_meal():
    payload = request.get_json() or {}
    date_str = payload.get('date') or get_today_str()
    meal_type = payload.get('meal_type')
    meal_index = payload.get('meal_index')

    if not meal_type or meal_index is None:
        return jsonify({'error': 'meal_type and meal_index are required'}), 400

    if meal_type not in ['breakfast', 'lunch', 'dinner']:
        return jsonify({'error': 'Invalid meal_type'}), 400

    data = load_data()
    day = ensure_day(data, date_str)

    try:
        meal_index = int(meal_index)
        if 0 <= meal_index < len(day['meals'][meal_type]):
            # Remove the meal
            del day['meals'][meal_type][meal_index]
            save_data(data)

            totals = compute_totals(day)
            return jsonify({
                'success': True,
                'day': {
                    'date': date_str,
                    'goals': data['goals'],
                    'meals': day['meals'],
                    'totals': totals
                }
            })
        else:
            return jsonify({'error': 'Invalid meal_index'}), 400
    except ValueError:
        return jsonify({'error': 'meal_index must be a number'}), 400

if __name__ == '__main__':
    # 배포 환경에서는 PORT 환경변수 사용, 로컬에서는 9080 사용
    port = int(os.environ.get('PORT', 9080))
    debug = os.environ.get('FLASK_ENV') != 'production'
    app.run(debug=debug, host='0.0.0.0', port=port)
