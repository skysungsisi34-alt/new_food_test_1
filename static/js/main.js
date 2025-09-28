// Global variables
let uploadedFile = null;
let currentDay = null;
let selectedDate = null;
let selectedMealType = 'breakfast';
let currentMonth = new Date().getMonth();
let currentYear = new Date().getFullYear();

// Initialize the application
document.addEventListener('DOMContentLoaded', function() {
    initializeApp();
});

function initializeApp() {
    setupEventListeners();
    renderCalendar();
    updateSelectedDateInfo();
}

function setupEventListeners() {
    // Calendar navigation
    document.getElementById('prevMonth').addEventListener('click', () => {
        currentMonth--;
        if (currentMonth < 0) {
            currentMonth = 11;
            currentYear--;
        }
        renderCalendar();
    });

    document.getElementById('nextMonth').addEventListener('click', () => {
        currentMonth++;
        if (currentMonth > 11) {
            currentMonth = 0;
            currentYear++;
        }
        renderCalendar();
    });

    // Meal selection
    document.querySelectorAll('.meal-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            document.querySelectorAll('.meal-btn').forEach(b => b.classList.remove('active'));
            e.currentTarget.classList.add('active');
            selectedMealType = e.currentTarget.dataset.meal;
        });
    });

    // File upload
    const uploadArea = document.getElementById('uploadArea');
    const imageInput = document.getElementById('imageInput');
    const analyzeBtn = document.getElementById('analyzeBtn');

    uploadArea.addEventListener('click', () => {
        imageInput.click();
    });

    imageInput.addEventListener('change', handleFileSelect);
    uploadArea.addEventListener('dragover', handleDragOver);
    uploadArea.addEventListener('dragleave', handleDragLeave);
    uploadArea.addEventListener('drop', handleDrop);

    analyzeBtn.addEventListener('click', analyzeImage);

    // Close results
    document.getElementById('closeResults').addEventListener('click', () => {
        document.getElementById('analysisResults').style.display = 'none';
    });
}

// Calendar functions
function renderCalendar() {
    const calendarGrid = document.getElementById('calendarGrid');
    const currentMonthElement = document.getElementById('currentMonth');
    
    // Update month display
    const monthNames = ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'];
    currentMonthElement.textContent = `${currentYear}년 ${monthNames[currentMonth]}`;

    // Clear calendar
    calendarGrid.innerHTML = '';

    // Add day headers
    const dayHeaders = ['일', '월', '화', '수', '목', '금', '토'];
    dayHeaders.forEach(day => {
        const dayHeader = document.createElement('div');
        dayHeader.className = 'day-header';
        dayHeader.textContent = day;
        calendarGrid.appendChild(dayHeader);
    });

    // Get first day of month and number of days
    const firstDay = new Date(currentYear, currentMonth, 1).getDay();
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

    // Add empty cells for days before month starts
    for (let i = 0; i < firstDay; i++) {
        const emptyDay = document.createElement('div');
        emptyDay.className = 'calendar-day empty';
        calendarGrid.appendChild(emptyDay);
    }

    // Add days of month
    for (let day = 1; day <= daysInMonth; day++) {
        const dayElement = document.createElement('div');
        dayElement.className = 'calendar-day';
        dayElement.dataset.date = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        
        const dayNumber = document.createElement('div');
        dayNumber.className = 'day-number';
        dayNumber.textContent = day;
        dayElement.appendChild(dayNumber);

        // Check if this day has data and get total calories
        checkDayData(dayElement.dataset.date).then(data => {
            if (data.hasData) {
                dayElement.classList.add('has-data');
                
                // Add calories display
                const caloriesDisplay = document.createElement('div');
                caloriesDisplay.className = 'day-calories';
                caloriesDisplay.textContent = `${data.totalCalories} kcal`;
                dayElement.appendChild(caloriesDisplay);
            }
        });

        dayElement.addEventListener('click', () => selectDate(dayElement.dataset.date));
        calendarGrid.appendChild(dayElement);
    }
}

async function checkDayData(date) {
    try {
        const response = await fetch(`/day?date=${encodeURIComponent(date)}`);
        const json = await response.json();
        if (json.success && json.day) {
            const day = json.day;
            const hasAnyMeals = day.meals.breakfast.length > 0 || 
                              day.meals.lunch.length > 0 || 
                              day.meals.dinner.length > 0;
            
            return {
                hasData: hasAnyMeals,
                totalCalories: day.totals.calories || 0
            };
        }
    } catch (error) {
        console.error('Error checking day data:', error);
    }
    return { hasData: false, totalCalories: 0 };
}

function selectDate(date) {
    selectedDate = date;
    
    // Update calendar selection
    document.querySelectorAll('.calendar-day').forEach(day => {
        day.classList.remove('selected');
    });
    document.querySelector(`[data-date="${date}"]`).classList.add('selected');

    // Show selected date section
    document.getElementById('selectedDateSection').style.display = 'block';
    
    // Update date display
    const dateObj = new Date(date);
    const dateString = `${dateObj.getFullYear()}년 ${dateObj.getMonth() + 1}월 ${dateObj.getDate()}일`;
    document.getElementById('selectedDateTitle').textContent = dateString;

    // Load day data and show daily meals
    loadDayData(date);
    showDailyMealsSection();
}

function showDailyMealsSection() {
    const dailyMealsSection = document.getElementById('dailyMeals');
    if (dailyMealsSection) {
        dailyMealsSection.style.display = 'block';
    }
}

async function loadDayData(date) {
    try {
        const response = await fetch(`/day?date=${encodeURIComponent(date)}`);
        const json = await response.json();
        
        if (json.success) {
            currentDay = json.day;
            updateSelectedDateInfo();
            updateDailyMeals();
        }
    } catch (error) {
        console.error('Error loading day data:', error);
    }
}

function updateSelectedDateInfo() {
    if (!currentDay) return;

    const totals = currentDay.totals;
    const goals = currentDay.goals;
    
    // Update daily progress
    const progress = Math.min((totals.calories / goals.daily_calorie_goal) * 360, 360);
    const progressCircle = document.getElementById('dailyProgressCircle');
    progressCircle.style.setProperty('--progress', `${progress}deg`);
    
    document.getElementById('dailyProgressValue').textContent = totals.calories;
    document.getElementById('dailyGoal').textContent = goals.daily_calorie_goal;
}

function updateDailyMeals() {
    if (!currentDay) return;

    const mealsList = document.getElementById('dailyMeals');
    const mealsListContainer = mealsList.querySelector('.meals-list');
    
    mealsListContainer.innerHTML = '';
    
    const mealTypes = ['breakfast', 'lunch', 'dinner'];
    const mealNames = { breakfast: '아침', lunch: '점심', dinner: '저녁' };
    
    mealTypes.forEach(mealType => {
        const meals = currentDay.meals[mealType];
        if (meals.length > 0) {
            const mealCard = document.createElement('div');
            mealCard.className = 'meal-card';
            
            let totalCalories = 0;
            let mealHTML = `
                <div class="meal-card-header">
                    <span class="meal-type">${mealNames[mealType]}</span>
                    <span class="meal-total-calories">${totalCalories} kcal</span>
                </div>
                <div class="meal-foods">
            `;
            
            meals.forEach((meal, mealIndex) => {
                totalCalories += meal.calories;
                const imageHTML = meal.filename ? 
                    `<img src="/uploads/${meal.filename}" alt="${meal.name}" class="meal-food-image">` : '';
                
                mealHTML += `
                    <div class="meal-food-item" onclick="toggleMealDetails('${mealType}-${mealIndex}')">
                        <div class="meal-food-info">
                            ${imageHTML}
                            <div class="meal-food-details">
                                <span class="food-item-name">${meal.name}</span>
                                <div class="meal-food-meta">
                                    <span class="food-item-calories">${meal.calories} kcal</span>
                                    <div class="meal-actions">
                                        <i class="fas fa-chevron-down expand-icon" id="icon-${mealType}-${mealIndex}"></i>
                                        <button class="delete-meal-btn" onclick="deleteMeal(event, '${mealType}', ${mealIndex})" title="삭제">
                                            <i class="fas fa-trash"></i>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div class="meal-details" id="details-${mealType}-${mealIndex}" style="display: none;">
                            <div class="details-content">
                                ${meal.foods && meal.foods.length > 0 ? `
                                    <div class="detail-section">
                                        <h5>구성 음식</h5>
                                        ${meal.foods.map(food => `
                                            <div class="detail-food-item">
                                                <div class="detail-food-info">
                                                    <span class="detail-food-name">${food.name}</span>
                                                    <span class="detail-food-portion">${food.portion}g</span>
                                                </div>
                                                <div class="detail-nutrition">
                                                    <span class="detail-calories">${food.calories} kcal</span>
                                                    <div class="detail-macros">
                                                        <span>P: ${food.protein}g</span>
                                                        <span>F: ${food.fat}g</span>
                                                        <span>C: ${food.carbs}g</span>
                                                    </div>
                                                </div>
                                            </div>
                                        `).join('')}
                                    </div>
                                ` : ''}
                                <div class="detail-section">
                                    <h5>총 영양소</h5>
                                    <div class="total-nutrition-grid">
                                        <div class="nutrition-item">
                                            <span class="nutrition-value">${meal.calories}</span>
                                            <span class="nutrition-label">칼로리</span>
                                        </div>
                                        <div class="nutrition-item">
                                            <span class="nutrition-value">${meal.protein}g</span>
                                            <span class="nutrition-label">단백질</span>
                                        </div>
                                        <div class="nutrition-item">
                                            <span class="nutrition-value">${meal.fat}g</span>
                                            <span class="nutrition-label">지방</span>
                                        </div>
                                        <div class="nutrition-item">
                                            <span class="nutrition-value">${meal.carbs}g</span>
                                            <span class="nutrition-label">탄수화물</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                `;
            });
            
            mealHTML += '</div>';
            mealCard.innerHTML = mealHTML;
            
            // Update total calories in header
            mealCard.querySelector('.meal-total-calories').textContent = `${totalCalories} kcal`;
            
            mealsListContainer.appendChild(mealCard);
        }
    });
    
    if (mealsListContainer.children.length > 0) {
        mealsList.style.display = 'block';
    } else {
        mealsList.style.display = 'none';
    }
}

// File handling functions
function handleFileSelect(event) {
    const file = event.target.files[0];
    if (file) {
        processFile(file);
    }
}

function handleDragOver(event) {
    event.preventDefault();
    event.currentTarget.classList.add('dragover');
}

function handleDragLeave(event) {
    event.currentTarget.classList.remove('dragover');
}

function handleDrop(event) {
    event.preventDefault();
    event.currentTarget.classList.remove('dragover');
    
    const files = event.dataTransfer.files;
    if (files.length > 0) {
        processFile(files[0]);
    }
}

function processFile(file) {
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
        alert('지원하지 않는 파일 형식입니다. JPG, PNG, GIF, WebP 파일을 업로드해주세요.');
        return;
    }

    if (file.size > 16 * 1024 * 1024) {
        alert('파일 크기가 너무 큽니다. 16MB 이하의 파일을 업로드해주세요.');
        return;
    }

    uploadedFile = file;
    updateUploadArea(file.name);
    document.getElementById('analyzeBtn').disabled = false;
}

function updateUploadArea(fileName) {
    const uploadArea = document.getElementById('uploadArea');
    
    // Create image preview
    const reader = new FileReader();
    reader.onload = function(e) {
        uploadArea.innerHTML = `
            <div class="upload-content">
                <div class="image-preview">
                    <img src="${e.target.result}" alt="업로드된 이미지" style="max-width: 200px; max-height: 200px; border-radius: 12px; margin-bottom: 12px;">
                </div>
                <i class="fas fa-check-circle" style="color: #48bb78;"></i>
                <h4>업로드 완료</h4>
                <p>${fileName}</p>
                <button type="button" class="change-image-btn" onclick="resetUploadArea()">
                    <i class="fas fa-redo"></i> 다른 이미지 선택
                </button>
            </div>
        `;
    };
    reader.readAsDataURL(uploadedFile);
    
    uploadArea.style.borderColor = '#48bb78';
    uploadArea.style.background = '#f0fff4';
}

function resetUploadArea() {
    const uploadArea = document.getElementById('uploadArea');
    uploadArea.innerHTML = `
        <div class="upload-content">
            <i class="fas fa-camera-retro"></i>
            <h4>음식 사진 업로드</h4>
            <p>사진을 드래그하거나 클릭하여 업로드하세요</p>
            <input type="file" id="imageInput" accept="image/*" hidden>
        </div>
    `;
    uploadArea.style.borderColor = '#cbd5e0';
    uploadArea.style.background = '#f8fafc';
    
    uploadedFile = null;
    document.getElementById('analyzeBtn').disabled = true;
    
    // Re-attach event listeners
    document.getElementById('imageInput').addEventListener('change', handleFileSelect);
    uploadArea.addEventListener('click', () => {
        document.getElementById('imageInput').click();
    });
}

// Image analysis function
async function analyzeImage() {
    if (!uploadedFile) {
        alert('먼저 이미지를 업로드해주세요.');
        return;
    }

    if (!selectedDate) {
        alert('먼저 날짜를 선택해주세요.');
        return;
    }

    showLoading(true);

    try {
        // Upload file
        const uploadResult = await uploadFile();
        if (!uploadResult.success) {
            throw new Error(uploadResult.error || '파일 업로드에 실패했습니다.');
        }

        // Analyze image
        const analysisResult = await analyzeImageWithAI(uploadResult.filename);
        if (!analysisResult.success) {
            throw new Error(analysisResult.error || '이미지 분석에 실패했습니다.');
        }

        // Display results
        displayAnalysisResults(analysisResult.analysis);
        
        // Store analysis data for potential saving
        window.currentAnalysisData = analysisResult.analysis;

    } catch (error) {
        console.error('Analysis error:', error);
        alert('분석 중 오류가 발생했습니다: ' + error.message);
    } finally {
        showLoading(false);
    }
}

async function uploadFile() {
    const formData = new FormData();
    formData.append('file', uploadedFile);

    const response = await fetch('/upload', {
        method: 'POST',
        body: formData
    });

    return await response.json();
}

async function analyzeImageWithAI(filename) {
    // 안전한 파일명을 전역 변수에 저장
    window.lastUploadedFilename = filename;
    
    const response = await fetch('/analyze', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ 
            filename: filename,
            date: selectedDate,
            meal_type: selectedMealType
        })
    });

    return await response.json();
}

function displayAnalysisResults(analysis) {
    const resultsContainer = document.getElementById('analysisResults');
    const resultContent = resultsContainer.querySelector('.results-content');
    
    if (!analysis.foods || analysis.foods.length === 0) {
        resultContent.innerHTML = '<p>분석할 수 있는 음식을 찾을 수 없습니다.</p>';
        resultsContainer.style.display = 'block';
        return;
    }

    let html = '';
    
    // Food items
    analysis.foods.forEach(food => {
        html += `
            <div class="food-item">
                <div class="food-header">
                    <div>
                        <div class="food-name">${food.name}</div>
                        <div class="food-portion">${food.portion}g</div>
                    </div>
                    <div class="food-calories">${food.calories} kcal</div>
                </div>
                <div class="nutrition-info">
                    <div class="nutrition-item">
                        <div class="nutrition-value">${food.protein}g</div>
                        <div class="nutrition-label">단백질</div>
                    </div>
                    <div class="nutrition-item">
                        <div class="nutrition-value">${food.carbs}g</div>
                        <div class="nutrition-label">탄수화물</div>
                    </div>
                    <div class="nutrition-item">
                        <div class="nutrition-value">${food.fat}g</div>
                        <div class="nutrition-label">지방</div>
                    </div>
                </div>
                <div class="food-details">
                    ${food.note ? `<div class="food-note">${food.note}</div>` : ''}
                    ${food.tip ? `<div class="food-tip">💡 ${food.tip}</div>` : ''}
                </div>
            </div>
        `;
    });

    // Totals
    html += `
        <div class="totals-section">
            <div class="totals-header">총 영양소</div>
            <div class="totals-grid">
                <div class="total-item">
                    <div class="total-value">${analysis.totals.calories}</div>
                    <div class="total-label">칼로리</div>
                </div>
                <div class="total-item">
                    <div class="total-value">${analysis.totals.protein}g</div>
                    <div class="total-label">단백질</div>
                </div>
                <div class="total-item">
                    <div class="total-value">${analysis.totals.carbs}g</div>
                    <div class="total-label">탄수화물</div>
                </div>
                <div class="total-item">
                    <div class="total-value">${analysis.totals.fat}g</div>
                    <div class="total-label">지방</div>
                </div>
            </div>
        </div>
    `;

    // Meal summary
    if (analysis.mealSummary) {
        html += `
            <div class="meal-summary">
                <div class="summary-quality">${analysis.mealSummary.quality}</div>
                <div class="summary-tip">${analysis.mealSummary.overallTip}</div>
            </div>
        `;
    }

    // Add save button
    html += `
        <div class="save-section">
            <button class="save-meal-btn" id="saveMealBtn">
                <i class="fas fa-save"></i>
                이 식사를 저장하시겠습니까?
            </button>
        </div>
    `;

    resultContent.innerHTML = html;
    resultsContainer.style.display = 'block';
    
    // Add save button event listener
    document.getElementById('saveMealBtn').addEventListener('click', async () => {
        if (window.currentAnalysisData) {
            await addMealToDay(window.currentAnalysisData);
            document.getElementById('analysisResults').style.display = 'none';
        }
    });
}

async function addMealToDay(analysis) {
    // 서버에서 반환된 안전한 파일명 사용
    let safeFilename = null;
    if (window.lastUploadedFilename) {
        safeFilename = window.lastUploadedFilename;
    } else if (uploadedFile) {
        // 파일을 다시 업로드하여 안전한 파일명 얻기
        const uploadResult = await uploadFile();
        if (uploadResult.success) {
            safeFilename = uploadResult.filename;
        }
    }

    const mealData = {
        name: '분석된 식사',
        calories: analysis.totals.calories,
        protein: analysis.totals.protein,
        fat: analysis.totals.fat,
        carbs: analysis.totals.carbs,
        foods: analysis.foods,
        filename: safeFilename
    };

    console.log('=== FRONTEND ADD MEAL DATA ===');
    console.log('Meal data:', mealData);
    console.log('Selected date:', selectedDate);
    console.log('Selected meal type:', selectedMealType);
    console.log('Uploaded file:', uploadedFile);
    console.log('===============================');

    try {
        const requestBody = { 
            meal: mealData,
            date: selectedDate, 
            meal_type: selectedMealType 
        };
        
        console.log('Request body:', requestBody);
        
        const response = await fetch('/add_meal', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(requestBody)
        });

        const result = await response.json();
        console.log('Add meal response:', result);
        
        if (result.success) {
            currentDay = result.day;
            updateSelectedDateInfo();
            updateDailyMeals();
            showNotification('식사가 추가되었습니다!');
            
            // Refresh calendar to show updated data
            setTimeout(() => {
                renderCalendar();
            }, 500);
        } else {
            console.error('Add meal failed:', result.error);
            showNotification(`식사 추가 실패: ${result.error}`, 'error');
        }
    } catch (error) {
        console.error('Error adding meal:', error);
        showNotification('식사 추가 중 오류가 발생했습니다.', 'error');
    }
}

// Utility functions
function showLoading(show) {
    const overlay = document.getElementById('loadingOverlay');
    if (show) {
        overlay.classList.add('show');
    } else {
        overlay.classList.remove('show');
    }
}

function showNotification(message, type = 'success') {
    const notification = document.getElementById('notification');
    const textElement = notification.querySelector('.notification-text');
    
    textElement.textContent = message;
    
    if (type === 'error') {
        notification.style.background = '#f56565';
    } else {
        notification.style.background = '#48bb78';
    }
    
    notification.classList.add('show');
    
    setTimeout(() => {
        notification.classList.remove('show');
    }, 3000);
}

// Meal details toggle function
function toggleMealDetails(mealId) {
    const detailsElement = document.getElementById(`details-${mealId}`);
    const iconElement = document.getElementById(`icon-${mealId}`);
    
    if (detailsElement.style.display === 'none') {
        detailsElement.style.display = 'block';
        iconElement.classList.remove('fa-chevron-down');
        iconElement.classList.add('fa-chevron-up');
        detailsElement.classList.add('expanded');
    } else {
        detailsElement.style.display = 'none';
        iconElement.classList.remove('fa-chevron-up');
        iconElement.classList.add('fa-chevron-down');
        detailsElement.classList.remove('expanded');
    }
}

// Delete meal function
async function deleteMeal(event, mealType, mealIndex) {
    event.stopPropagation(); // Prevent triggering the expand/collapse
    
    if (!confirm('이 식사를 삭제하시겠습니까?')) {
        return;
    }
    
    try {
        const response = await fetch('/delete_meal', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ 
                date: selectedDate, 
                meal_type: mealType,
                meal_index: mealIndex
            })
        });

        const result = await response.json();
        if (result.success) {
            currentDay = result.day;
            updateSelectedDateInfo();
            updateDailyMeals();
            showNotification('식사가 삭제되었습니다.');
            
            // Refresh calendar to show updated data
            setTimeout(() => {
                renderCalendar();
            }, 500);
        } else {
            showNotification('삭제 중 오류가 발생했습니다.', 'error');
        }
    } catch (error) {
        console.error('Error deleting meal:', error);
        showNotification('삭제 중 오류가 발생했습니다.', 'error');
    }
}