// --- Global Data Stores ---
let unitCount = 0;
let questionIdCounter = 0;
let activeUnit = 1;
let allUnitsData = {};
let generatedSets = [];

// --- Theme Management ---
document.getElementById('theme-toggle').addEventListener('click', () => {
    document.body.classList.toggle('dark-mode');
    localStorage.setItem('theme', document.body.classList.contains('dark-mode') ? 'dark' : 'light');
});

function loadTheme() {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
        document.body.classList.add('dark-mode');
    }
}

// --- UI Feedback Functions ---
function showMessage(title, message) {
    document.getElementById("overlay").style.display = "block";
    const msgBox = document.getElementById("messageBox");
    msgBox.style.display = "block";
    msgBox.querySelector('.title').textContent = title;
    msgBox.querySelector('.content').textContent = message;
}

function closeMessage() {
    document.getElementById("overlay").style.display = "none";
    document.getElementById("messageBox").style.display = "none";
}

function showLoading(show = true) {
    document.getElementById("overlay").style.display = show ? "block" : "none";
    document.getElementById("loadingBox").style.display = show ? "flex" : "none";
}

// --- Step 1: Question Management ---

function parseAndSeparateAnswer(textBlock) {
    const answerRegex = /^(.*?)(Answer:.*)$/si;
    const match = textBlock.trim().match(answerRegex);
    if (match) {
        return {
            questionText: match[1].trim(),
            answerText: match[2].trim()
        };
    }
    return {
        questionText: textBlock.trim(),
        answerText: ''
    };
}

function renderUnit(unitNumber) {
    const unitData = allUnitsData[unitNumber];
    const container = document.getElementById(`unit-question-list-${unitNumber}`);
    if (!container) return;

    let html = '';
    const questionTypes = { mcqs: 'MCQs', vshorts: 'Very Short Answer', shorts: 'Short Answer', longs: 'Long Answer' };

    for (const type in questionTypes) {
        if (!unitData[type]) continue;
        html += `<div class="question-category"><h3>${questionTypes[type]}</h3>`;

        unitData[type].forEach(q => {
            if (q.isOrGroup) {
                let orGroupHtml = `<div class="or-group-wrapper" data-group-id="${q.id}">
                                     <div class="or-group-main">
                                         <input type="checkbox" class="question-select-checkbox" data-question-id="${q.id}" data-unit="${q.unit}" data-type="${q.type}" data-is-group="true">
                                         <div class="or-group-content">`;
                orGroupHtml += q.questions.map(subQ => {
                    const fullTextForTextarea = subQ.answer ? `${subQ.text}\n${subQ.answer}` : subQ.text;
                    return `<div class="question-item-wrapper" data-question-id="${subQ.id}">
                                <div class="question-block">
                                    <textarea class="question-textarea" oninput="updateQuestionText(this, ${subQ.id})" onblur="renderUnit(${q.unit})" placeholder="Enter question...">${fullTextForTextarea}</textarea>
                                </div>
                            </div>`;
                }).join('<div class="or-separator">OR</div>');
                orGroupHtml += `</div></div>
                                 <div class="or-group-actions">
                                     <button class="secondary-btn" onclick="ungroupOrQuestions(${q.unit}, ${q.id}, '${q.type}')">Ungroup</button>
                                     <button class="remove-q-btn" onclick="removeQuestion(${q.unit}, ${q.id}, '${q.type}')">&times;</button>
                                 </div></div>`;
                html += orGroupHtml;
            } else {
                const fullTextForTextarea = q.answer ? `${q.text}\n${q.answer}` : q.text;
                html += `
                    <div class="question-item-wrapper" data-question-id="${q.id}">
                        <div class="question-block">
                            <input type="checkbox" class="question-select-checkbox" data-question-id="${q.id}" data-unit="${unitNumber}" data-type="${type}">
                            <textarea class="question-textarea" oninput="updateQuestionText(this, ${q.id})" onblur="renderUnit(${unitNumber})" onpaste="handlePaste(event, ${unitNumber}, ${q.id}, '${type}')" placeholder="Enter your question text here...">${fullTextForTextarea}</textarea>
                            <button class="remove-q-btn" onclick="removeQuestion(${unitNumber}, ${q.id}, '${type}')">&times;</button>
                        </div>
                    </div>`;
            }
        });
        html += `<button class="add-q-btn" onclick="addQuestion(${unitNumber}, '${type}')">+ Add ${questionTypes[type]}</button></div>`;
    }
    container.innerHTML = html;
    container.querySelectorAll('textarea').forEach(autoResize);
}

function handlePaste(event, unitNumber, targetQuestionId, type) {
    event.preventDefault();
    const pasteData = (event.clipboardData || window.clipboardData).getData('text');
    const questionBlocks = pasteData.trim().split(/\n\s*\n/);
    if (questionBlocks.length === 0) return;

    const currentQuestion = findQuestionById(targetQuestionId);
    if (currentQuestion) {
        const { questionText, answerText } = parseAndSeparateAnswer(questionBlocks[0]);
        currentQuestion.text = questionText;
        currentQuestion.answer = answerText;
    }

    questionBlocks.slice(1).forEach(block => addQuestion(unitNumber, type, block));
    renderUnit(unitNumber);
}

function updateQuestionText(textarea, questionId) {
    const question = findQuestionById(questionId);
    if (question) {
        const { questionText, answerText } = parseAndSeparateAnswer(textarea.value);
        question.text = questionText;
        question.answer = answerText;
    }
    autoResize(textarea);
}

function addQuestion(unitNumber, type, fullText = '') {
    questionIdCounter++;
    const { questionText, answerText } = parseAndSeparateAnswer(fullText);
    const newQuestion = {
        id: questionIdCounter,
        text: questionText,
        answer: answerText,
        isOrGroup: false,
        unit: unitNumber,
        type: type
    };

    if (!allUnitsData[unitNumber][type]) allUnitsData[unitNumber][type] = [];
    allUnitsData[unitNumber][type].push(newQuestion);
    renderUnit(unitNumber);
}

function removeQuestion(unitNumber, questionId, type) {
    allUnitsData[unitNumber][type] = allUnitsData[unitNumber][type].filter(q => q.id !== questionId);
    renderUnit(unitNumber);
}

function groupOrQuestions() {
    const selectedCheckboxes = document.querySelectorAll('.question-select-checkbox:checked');
    if (selectedCheckboxes.length < 2) {
        return showMessage('Selection Error', 'Please select at least two questions to group.');
    }

    const firstCheckbox = selectedCheckboxes[0];
    const unitNumber = firstCheckbox.dataset.unit;
    const questionType = firstCheckbox.dataset.type;

    for (const checkbox of selectedCheckboxes) {
        if (checkbox.dataset.unit !== unitNumber || checkbox.dataset.type !== questionType || checkbox.dataset.isGroup === 'true') {
            return showMessage('Grouping Error', 'All selected questions must be from the same unit, of the same type, and not already in a group.');
        }
    }

    const questionIdsToGroup = Array.from(selectedCheckboxes).map(cb => parseInt(cb.dataset.questionId));
    const typeArray = allUnitsData[unitNumber][questionType];

    const questionsToGroup = [];
    const remainingQuestions = typeArray.filter(q => {
        if (questionIdsToGroup.includes(q.id)) {
            questionsToGroup.push(q);
            return false;
        }
        return true;
    });

    if (questionsToGroup.length > 0) {
        questionIdCounter++;
        const newGroup = {
            id: questionIdCounter,
            isOrGroup: true,
            questions: questionsToGroup,
            unit: parseInt(unitNumber),
            type: questionType
        };
        allUnitsData[unitNumber][questionType] = [...remainingQuestions, newGroup];
        renderUnit(unitNumber);
    }
}

function ungroupOrQuestions(unitNumber, groupId, type) {
    const typeArray = allUnitsData[unitNumber][type];
    const groupToUngroup = typeArray.find(q => q.id === groupId && q.isOrGroup);
    if (!groupToUngroup) return;

    const ungroupedQuestions = groupToUngroup.questions;
    const newTypeArray = typeArray.filter(q => q.id !== groupId);
    allUnitsData[unitNumber][type] = [...newTypeArray, ...ungroupedQuestions];
    renderUnit(unitNumber);
}


function findQuestionById(id) {
    for (const unitNum in allUnitsData) {
        for (const type in allUnitsData[unitNum]) {
            const items = allUnitsData[unitNum][type];
            if (!Array.isArray(items)) continue;
            for (const item of items) {
                if (item.isOrGroup) {
                    const foundSubQuestion = item.questions.find(subQ => subQ.id === id);
                    if (foundSubQuestion) return foundSubQuestion;
                } else if (item.id === id) {
                    return item;
                }
            }
        }
    }
    return null;
}


function addUnit() {
    unitCount++;
    allUnitsData[unitCount] = { mcqs: [], vshorts: [], shorts: [], longs: [] };
    document.getElementById('unit-list').innerHTML += `<li><button class="unit-btn" id="unit-btn-${unitCount}" onclick="showUnit(${unitCount})">Unit ${unitCount}</button></li>`;

    const areasContainer = document.getElementById('question-areas-container');
    const newAreaWrapper = document.createElement('div');
    newAreaWrapper.className = 'unit-content-wrapper';
    newAreaWrapper.id = `unit-content-wrapper-${unitCount}`;
    newAreaWrapper.innerHTML = `<div class="unit-question-list" id="unit-question-list-${unitCount}"></div>`;
    areasContainer.appendChild(newAreaWrapper);

    showUnit(unitCount);
    addQuestion(unitCount, 'mcqs');
}

function showUnit(unitNumber) {
    activeUnit = unitNumber;
    document.querySelectorAll('.unit-content-wrapper').forEach(w => w.style.display = 'none');
    document.querySelectorAll('.unit-btn').forEach(b => b.classList.remove('active'));
    document.getElementById(`unit-content-wrapper-${unitNumber}`).style.display = 'flex';
    document.getElementById(`unit-btn-${unitNumber}`).classList.add('active');
    renderUnit(unitNumber);
}

function autoResize(textarea) {
    textarea.style.height = 'auto';
    textarea.style.height = (textarea.scrollHeight) + 'px';
}

function isQuestionBankEmpty() {
    // Check every unit in your data store
    for (const unitNum in allUnitsData) {
        const unit = allUnitsData[unitNum];
        // Check every question type (mcqs, vshorts, etc.) in the unit
        for (const type in unit) {
            const questions = unit[type];
            // The .some() method checks if at least one element in the array passes the test.
            // Here, we check if there is at least one question object with trimmed text.
            if (Array.isArray(questions) && questions.some(q => q.text && q.text.trim() !== '')) {
                return false; // Found a question, so the bank is NOT empty.
            }
        }
    }
    return true; // If we get through all loops without finding a question, the bank is empty.
}

// --- Step 2: Configuration and Generation ---

function moveToStep2() {
    if (isQuestionBankEmpty()) {
        showMessage('Question Bank Empty', 'Please add at least one question before proceeding.');
        return; // Stop the function from continuing
    }
    document.getElementById('step1').style.display = 'none';
    const step2Container = document.getElementById('step2');
    step2Container.style.display = 'block';
    step2Container.innerHTML = `
        <div >
            <button class="back-btn" onclick="goBackToStep1()">&#8617;</button>
            
        </div>
        <div class="dashboard-grid">
            <div class="config-box">
                <h3>Question Bank Summary</h3>
                <div id="bankSummary"></div>
            </div>
            <div class="config-box">
                <h3>Paper Details</h3>
                <form id="paperDetailsForm" onsubmit="return false;">
                    <div class="form-row">
                        <div class="form-group"><label for="examName">Exam Name:</label><input type="text" id="examName" placeholder="e.g., Mid-Term Examination" required></div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label for="className">Class:</label><input type="text" id="className" placeholder="e.g., B.Tech CSE I Year" required></div>
                        <div class="form-group"><label for="year">Year:</label><input type="text" id="year" placeholder="e.g., II" required></div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label for="subject">Subject:</label><input type="text" id="subject" placeholder="e.g., Computer Science" required></div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label for="maxMarks">Max Marks:</label><input type="number" id="maxMarks" placeholder="75" required readonly><small><i>(Auto-Calculated)</i></small></div>
                        <div class="form-group"><label for="timeAllowed">Time Allowed:</label><input type="text" id="timeAllowed" placeholder="e.g., 3 Hours" required></div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label for="examDate">Exam Date:</label><input type="date" id="examDate" required></div>
                    </div>
                </form>
            </div>
        </div>
        <div class="config-box">
            <h3>Set Generation Rules</h3>
            <form id="setGenerationForm" onsubmit="return false;" class="set-gen-form">
                <div class="form-group sets-group"><label for="numSets">Number of Sets:</label><input type="number" id="numSets" value="2" min="1"></div><hr>
                ${createSectionRulesHTML('mcq', 'MCQs', 0, 1)}
                ${createSectionRulesHTML('vshort', 'Very Short', 0, 2)}
                ${createSectionRulesHTML('short', 'Short Answer', 0, 5)}
                ${createSectionRulesHTML('long', 'Long Answer', 3, 10)}
                <hr>
                <div class="form-group" style="padding-left: 1rem; display: flex; align-items: center; gap: 0.5rem;">
                    <input type="checkbox" id="generateAnswerKey" checked style="width: auto;">
                    <label for="generateAnswerKey" style="margin: 0;">Generate answer key</label>
                </div>
            </form>
            <button class="primary-btn" onclick="generateAndDisplaySets()">Generate Sets & Preview</button>
        </div>
        <div id="previewArea" class="config-box" style="display:none;">
            <h3>Generated Sets Preview</h3>
            <div id="set-tabs"></div>
            <div id="set-content"></div>
            <div id="download-actions" style="margin-top: 20px; display: flex; gap: 10px;">
                <button id="downloadQpBtn" class="primary-btn">Download Question Paper</button>
                <button id="downloadKeyBtn" class="secondary-btn">Download Answer Key</button>
            </div>
        </div>
    `;
    updateBankSummary();
    calculateTotalMarks();
    document.getElementById('downloadQpBtn').addEventListener('click', () => downloadPDF('questionPaper'));
    document.getElementById('downloadKeyBtn').addEventListener('click', () => downloadPDF('answerKey'));
}
function goBackToStep1() {
    document.getElementById('step2').style.display = 'none';
    document.getElementById('step1').style.display = 'flex';
}

function createSectionRulesHTML(prefix, title, numQ, marks) {
    return `
        <div class="section-rules">
            <h4>${title}</h4>
            <div class="form-group"><label for="num${prefix.toUpperCase()}">Questions to Generate:</label><input type="number" id="num${prefix.toUpperCase()}" value="${numQ}" min="0" oninput="syncAttemptCount('${prefix}'); calculateTotalMarks();"></div>
            <div class="form-group"><label for="${prefix}Marks">Marks per question:</label><input type="number" id="${prefix}Marks" value="${marks}" min="0" oninput="calculateTotalMarks()"></div>
            <div class="form-group"><label for="${prefix}NoteType">Section Note:</label>
                <select id="${prefix}NoteType" onchange="handleNoteTypeChange('${prefix}')">
                    <option value="compulsory" selected>All questions compulsory</option>
                    <option value="attempt">Attempt any ___</option>
                    <option value="custom">Custom</option>
                </select>
            </div>
            <div class="form-group" id="${prefix}AttemptNoteGroup" style="display:none;"><label for="${prefix}AttemptCount">Questions to Attempt:</label><input type="number" id="${prefix}AttemptCount" value="${numQ}" min="0" oninput="calculateTotalMarks()"></div>
            <div class="form-group" id="${prefix}CustomNoteGroup" style="display:none;"><label for="${prefix}CustomNote">Custom Note:</label><input type="text" id="${prefix}CustomNote" placeholder="Enter custom note..."></div>
        </div>`;
}

function updateBankSummary() {
    const summary = { mcqs: 0, vshorts: 0, shorts: 0, longs: 0, units: new Set() };
    Object.keys(allUnitsData).forEach(unitNum => {
        summary.units.add(unitNum);
        Object.keys(allUnitsData[unitNum]).forEach(type => {
            summary[type] += allUnitsData[unitNum][type].length;
        });
    });
    document.getElementById('bankSummary').innerHTML = `
        <p>Total Units: <strong>${summary.units.size}</strong></p>
        <p>Total MCQs: <strong>${summary.mcqs}</strong></p>
        <p>Total Very Short: <strong>${summary.vshorts}</strong></p>
        <p>Total Short Answer: <strong>${summary.shorts}</strong></p>
        <p>Total Long Answer: <strong>${summary.longs}</strong></p>`;
}

function syncAttemptCount(prefix) {
    const generateInput = document.getElementById(`num${prefix.toUpperCase()}`);
    const attemptInput = document.getElementById(`${prefix}AttemptCount`);
    if (generateInput && attemptInput) attemptInput.value = generateInput.value;
}

function handleNoteTypeChange(prefix) {
    const noteType = document.getElementById(`${prefix}NoteType`).value;
    document.getElementById(`${prefix}AttemptNoteGroup`).style.display = (noteType === 'attempt') ? 'block' : 'none';
    document.getElementById(`${prefix}CustomNoteGroup`).style.display = (noteType === 'custom') ? 'block' : 'none';
    calculateTotalMarks();
}

function calculateTotalMarks() {
    let totalMarks = 0;
    const sections = ['mcq', 'vshort', 'short', 'long'];
    sections.forEach(prefix => {
        const noteType = document.getElementById(`${prefix}NoteType`).value;
        const marksPerQ = parseInt(document.getElementById(`${prefix}Marks`).value) || 0;
        let questionCount = 0;
        if (noteType === 'attempt') {
            questionCount = parseInt(document.getElementById(`${prefix}AttemptCount`).value) || 0;
        } else {
            const inputId = `num${prefix.toUpperCase()}`;
            if (document.getElementById(inputId)) {
                questionCount = parseInt(document.getElementById(inputId).value) || 0;
            }
        }
        totalMarks += questionCount * marksPerQ;
    });
    document.getElementById('maxMarks').value = totalMarks;
}

function shuffleArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
}

function selectFairly(questionsOfType, numToSelect, numSets) {
    const sets = Array.from({ length: numSets }, () => []);
    if (numToSelect === 0) return sets;

    // Separate OR groups from regular questions.
    const orGroups = questionsOfType.filter(q => q.isOrGroup);
    const regularQuestions = questionsOfType.filter(q => !q.isOrGroup);

    // --- Phase 1: Distribute OR Groups Evenly (The "Card Dealing" Method) ---
    // This is the highest priority to ensure fairness in question structure.
    shuffleArray(orGroups);
    for (let i = 0; i < orGroups.length; i++) {
        const setIndex = i % numSets;
        // Only add if the set is not already full.
        if (sets[setIndex].length < numToSelect) {
            sets[setIndex].push(orGroups[i]);
        }
    }

    // --- Phase 2: Fill Remaining Slots with Regular Questions (The "Smart" Method) ---
    // This phase maximizes unit diversity using the remaining slots.
    const unitPools = regularQuestions.reduce((acc, q) => {
        const unit = q.unit || 'Uncategorized';
        if (!acc[unit]) acc[unit] = [];
        acc[unit].push(q);
        return acc;
    }, {});

    for (const unit in unitPools) {
        shuffleArray(unitPools[unit]);
    }

    // Determine the maximum number of questions we need to fill in any given set.
    const maxSlots = numToSelect;

    for (let i = 0; i < maxSlots; i++) { // For each question "slot"
        for (let j = 0; j < numSets; j++) { // For each set

            // If this set is already full, skip to the next one.
            if (sets[j].length >= numToSelect) continue;

            // Get a list of units that still have regular questions available.
            const availableUnits = Object.keys(unitPools).filter(u => unitPools[u].length > 0);
            if (availableUnits.length === 0) break; // Stop if no more regular questions are left anywhere.

            const unitsInCurrentSet = new Set(sets[j].map(q => q.unit));
            let bestQuestionUnit = null;

            // Prioritize units NOT yet in the set.
            const preferredUnits = availableUnits.filter(u => !unitsInCurrentSet.has(parseInt(u)));

            if (preferredUnits.length > 0) {
                // Pick a question from a unit that's new to this set.
                bestQuestionUnit = preferredUnits[0];
            } else {
                // If all available units are already in the set, pick from the least represented one.
                const unitCounts = sets[j].reduce((acc, q) => {
                    acc[q.unit] = (acc[q.unit] || 0) + 1;
                    return acc;
                }, {});

                availableUnits.sort((a, b) => (unitCounts[a] || 0) - (unitCounts[b] || 0));
                bestQuestionUnit = availableUnits[0];
            }

            if (bestQuestionUnit) {
                const question = unitPools[bestQuestionUnit].pop();
                sets[j].push(question);
            }
        }
    }

    // Final shuffle within each set to randomize the final order of questions.
    sets.forEach(set => shuffleArray(set));
    return sets;
}



function generateAndDisplaySets() {
    const numSets = parseInt(document.getElementById("numSets").value);

    // 1. Create the main pool of questions from all units.
    const questionPool = { mcqs: [], vshorts: [], shorts: [], longs: [] };
    Object.values(allUnitsData).forEach(unit => {
        Object.keys(questionPool).forEach(type => {
            if (unit[type]) {
                questionPool[type].push(...unit[type]);
            }
        });
    });

    // 2. Initialize the final generatedSets array.
    generatedSets = Array.from({ length: numSets }, (_, i) => ({
        label: String.fromCharCode(65 + i),
        mcqs: [],
        vshorts: [],
        shorts: [],
        longs: []
    }));

    let insufficientWarning = false;

    // 3. For each question type, select questions for ALL sets at once.
    ['mcqs', 'vshorts', 'shorts', 'longs'].forEach(type => {
        const typeKey = type.slice(0, -1).toUpperCase(); // e.g., 'MCQ', 'VSHORT'
        const numToSelect = parseInt(document.getElementById(`num${typeKey}`).value);

        // Check if there are enough unique questions for all sets.
        if (questionPool[type].length < numToSelect * numSets) {
            insufficientWarning = true;
        }

        // The selectFairly function returns an array containing all the generated sets for this type.
        // e.g., [[setA_mcqs], [setB_mcqs]]
        const selectedSetsForType = selectFairly(questionPool[type], numToSelect, numSets);

        // 4. Distribute the selected questions into our final `generatedSets` structure.
        for (let i = 0; i < numSets; i++) {
            if (selectedSetsForType[i]) {
                generatedSets[i][type] = selectedSetsForType[i];
            }
        }
    });

    if (insufficientWarning) {
        showMessage("Warning", "Not enough unique questions available for one or more sections. Sets may be incomplete or share questions if the pool is too small.");
    }

    displayGeneratedSets();
    document.getElementById('previewArea').style.display = 'block';
}
function displayGeneratedSets() {
    const tabsContainer = document.getElementById('set-tabs');
    const contentContainer = document.getElementById('set-content');
    tabsContainer.innerHTML = '';
    contentContainer.innerHTML = '';

    generatedSets.forEach((set, index) => {
        tabsContainer.innerHTML += `<button class="tab-btn ${index === 0 ? 'active' : ''}" onclick="showSet(event, '${set.label}')">Set ${set.label}</button>`;
        let contentHtml = `<div id="set-content-${set.label}" class="tab-content ${index === 0 ? 'active' : ''}">`;

        const renderSection = (title, questions) => {
            if (!questions || questions.length === 0) return '';
            let sectionHtml = `<h4>${title}</h4><ol>`;
            questions.forEach(q => {
                if (q.isOrGroup) {
                    sectionHtml += `<li>${q.questions.map(m => m.text.replace(/\n/g, '<br>')).join(' <strong style="color: var(--or-group-border);">OR</strong> ')}</li>`;
                } else {
                    sectionHtml += `<li>${q.text.replace(/\n/g, '<br>')}</li>`;
                }
            });
            return sectionHtml + `</ol>`;
        };

        contentHtml += renderSection("MCQs", set.mcqs);
        contentHtml += renderSection("Very Short Answer", set.vshorts);
        contentHtml += renderSection("Short Answer", set.shorts);
        contentHtml += renderSection("Long Answer", set.longs);
        contentHtml += '</div>';
        contentContainer.innerHTML += contentHtml;
    });
}

function showSet(event, setName) {
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.getElementById(`set-content-${setName}`).classList.add('active');
    event.currentTarget.classList.add('active');
}

// This function should be called once when your application starts.
// async function configurePdfMakeFonts() {
//     // A helper function to fetch a font file and convert it to base64
//     const fontToBase64 = async (url) => {
//         const response = await fetch(url);

//         // NEW: Check if the fetch was successful
//         if (!response.ok) {
//             throw new Error(`Failed to fetch font: ${response.status} ${response.statusText} for URL ${url}`);
//         }

//         const blob = await response.blob();
//         return new Promise((resolve, reject) => {
//             const reader = new FileReader();
//             reader.onloadend = () => {
//                 // pdfmake wants only the base64 part, so we split the string at the comma and take the second part.
//                 const base64 = reader.result.split(',')[1];
//                 resolve(base64);
//             };
//             reader.onerror = reject;
//             reader.readAsDataURL(blob);
//         });
//     };

//     try {
//         // Fetch all font variants in parallel. 
//         // MAKE SURE YOU USE THE PATH YOU FOUND IN THE BROWSER TEST.
//         const [normal, bold, italics, bolditalics] = await Promise.all([
//             fontToBase64('js/fonts/times.ttf'),      // <-- Replace with your working path
//             fontToBase64('js/fonts/timesbd.ttf'),
//             fontToBase64('js/fonts/timesi.ttf'),
//             fontToBase64('js/fonts/timesbi.ttf')
//         ]);

//         // Configure pdfmake's fonts
//         pdfMake.fonts = {
//             TimesNewRoman: {
//                 normal: normal,
//                 bold: bold,
//                 italics: italics,
//                 bolditalics: bolditalics
//             }
//         };

//         console.log("✅ Times New Roman font configured successfully for pdfmake.");

//     } catch (error) {
//         // With the new check, this error message will be much more helpful
//         console.error("Error loading fonts for pdfmake:", error);
//         alert("There was an error loading the necessary fonts for PDF generation. Please check the console for details.");
//     }
// }

// // Call the function to set up the fonts when the page loads.
// configurePdfMakeFonts();




function downloadPDF(fileType) {
    const headerForm = document.getElementById('paperDetailsForm');
    if (!headerForm.checkValidity()) {
        return showMessage("Missing Details", "Please fill in all fields under 'Paper Details'.");
    }
    showLoading(true);

    const paperDetails = {
        examName: document.getElementById('examName').value,
        className: document.getElementById('className').value,
        year: document.getElementById('year').value,
        subject: document.getElementById('subject').value,
        maxMarks: document.getElementById('maxMarks').value,
        timeAllowed: document.getElementById('timeAllowed').value + ' hours',
        examDate: new Date(document.getElementById('examDate').value).toLocaleDateString('en-GB'),
    };

     const watermarkBase64 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAKoAAACcCAYAAADvVTAyAAAACXBIWXMAAAsTAAALEwEAmpwYAAAF8WlUWHRYTUw6Y29tLmFkb2JlLnhtcAAAAAAAPD94cGFja2V0IGJlZ2luPSLvu78iIGlkPSJXNU0wTXBDZWhpSHpyZVN6TlRjemtjOWQiPz4gPHg6eG1wbWV0YSB4bWxuczp4PSJhZG9iZTpuczptZXRhLyIgeDp4bXB0az0iQWRvYmUgWE1QIENvcmUgNi4wLWMwMDIgNzkuMTY0NDYwLCAyMDIwLzA1LzEyLTE2OjA0OjE3ICAgICAgICAiPiA8cmRmOlJERiB4bWxuczpyZGY9Imh0dHA6Ly93d3cudzMub3JnLzE5OTkvMDIvMjItcmRmLXN5bnRheC1ucyMiPiA8cmRmOkRlc2NyaXB0aW9uIHJkZjphYm91dD0iIiB4bWxuczp4bXA9Imh0dHA6Ly9ucy5hZG9iZS5jb20veGFwLzEuMC8iIHhtbG5zOmRjPSJodHRwOi8vcHVybC5vcmcvZGMvZWxlbWVudHMvMS4xLyIgeG1sbnM6cGhvdG9zaG9wPSJodHRwOi8vbnMuYWRvYmUuY29tL3Bob3Rvc2hvcC8xLjAvIiB4bWxuczp4bXBNTT0iaHR0cDovL25zLmFkb2JlLmNvbS94YXAvMS4wL21tLyIgeG1sbnM6c3RFdnQ9Imh0dHA6Ly9ucy5hZG9iZS5jb20veGFwLzEuMC9zVHlwZS9SZXNvdXJjZUV2ZW50IyIgeG1wOkNyZWF0b3JUb29sPSJBZG9iZSBQaG90b3Nob3AgMjEuMiAoV2luZG93cykiIHhtcDpDcmVhdGVEYXRlPSIyMDI1LTAxLTE2VDEzOjIzOjE3KzA1OjMwIiB4bXA6TW9kaWZ5RGF0ZT0iMjAyNS0wMS0xNlQxNTo1MDo1MiswNTozMCIgeG1wOk1ldGFkYXRhRGF0ZT0iMjAyNS0wMS0xNlQxNTo1MDo1MiswNTozMCIgZGM6Zm9ybWF0PSJpbWFnZS9wbmciIHBob3Rvc2hvcDpDb2xvck1vZGU9IjMiIHBob3Rvc2hvcDpJQ0NQcm9maWxlPSJzUkdCIElFQzYxOTY2LTIuMSIgeG1wTU06SW5zdGFuY2VJRD0ieG1wLmlpZDowODk5ZDA5OS1mNTdkLTQxNGQtODczMS02NjUyNmVlMTczMzEiIHhtcE1NOkRvY3VtZW50SUQ9ImFkb2JlOmRvY2lkOnBob3Rvc2hvcDo0YWQ2NzM4MC1hNGQxLTEyNDgtYTAzMi0zMTBiYjVmYjQ0ZGUiIHhtcE1NOk9yaWdpbmFsRG9jdW1lbnRJRD0ieG1wLmRpZDplZWM5YTFiOC1lNmQ5LTJmNGEtYjUxYi1iMmVjYjliNWNkNTAiPiA8eG1wTU06SGlzdG9yeT4gPHJkZjpTZXE+IDxyZGY6bGkgc3RFdnQ6YWN0aW9uPSJjcmVhdGVkIiBzdEV2dDppbnN0YW5jZUlEPSJ4bXAuaWlkOmVlYzlhMWI4LWU2ZDktMmY0YS1iNTFiLWIyZWNiOWI1Y2Q1MCIgc3RFdnQ6d2hlbj0iMjAyNS0wMS0xNlQxMzoyMzoxNyswNTozMCIgc3RFdnQ6c29mdHdhcmVBZ2VudD0iQWRvYmUgUGhvdG9zaG9wIDIxLjIgKFdpbmRvd3MpIi8+IDxyZGY6bGkgc3RFdnQ6YWN0aW9uPSJzYXZlZCIgc3RFdnQ6aW5zdGFuY2VJRD0ieG1wLmlpZDowODk5ZDA5OS1mNTdkLTQxNGQtODczMS02NjUyNmVlMTczMzEiIHN0RXZ0OndoZW49IjIwMjUtMDEtMTZUMTU6NTA6NTIrMDU6MzAiIHN0RXZ0OnNvZnR3YXJlQWdlbnQ9IkFkb2JlIFBob3Rvc2hvcCAyMS4yIChXaW5kb3dzKSIgc3RFdnQ6Y2hhbmdlZD0iLyIvPiA8L3JkZjpTZXE+IDwveG1wTU06SGlzdG9yeT4gPC9yZGY6RGVzY3JpcHRpb24+IDwvcmRmOlJERj4gPC94OnhtcG1ldGE+IDw/eHBhY2tldCBlbmQ9InIiPz5fLr6/AABq2ElEQVR4nO2dd5wV1fnwv+fMzK3b2WUpSxUBQYouYlcUjb2LMbaYxJZmiylGjWui0WiMSTSa2HvD3hu6KoqFFQFdkbrAUpZdtt8yd2bOef+Ye7cDiyLr79Xn8zksd8qpzzzn6UdorfkevodvO8i+7sD38D30Br5H1O/h/wR8j6jfw/8J+B5Rv4f/E2Bu6QEhxNdtQ9gzxu0k1qxcKLT6/sP4Pw6eFVz6XPHBY0+aOVOlL31tabw3Av0WEfVrgAAoKysTwbKyLxNTAw8GvdQZ32B738N2gJQM3HjSzJnbvd1vElHRWiOEkIAxl+A1e+KdJLUX+ibb/B6+IRDgSqv2/Ibsx6HJBFyttYJtsutuEb6xrTiDpKNGjTKAwL4ftdTWY94tBHxf/u8VNGwQ1h13VVYDBADrpJNOkmJ7YCnfvDAlYrGYAZiRSCR84XrzDkcYzVr7jE2PRYPSgo7PtP1O3+v4u2tRCFTHuhDo9PMK/13/WqZuv3SsP/Ou/06Ha3TsU4d22/rd0zXR3ufMu6T70GF8PY1LdZynLmNX0GmOOo0vPcZO/c6837XvbXO0+TVxpRG/vCE6Ewjl5ORYgFy+fPl2kzm+sYbSX5pYt26dAIx4PG49UeskFzmB+zb3ns7Kxf3vG6gxu6QvgPunO3D/+ybuf9/EufYRvCNPb/vt/vdNvAOPTz8qcC69Dfdnl/uTu9MUnFtfxx08Am/YGLyrH0Q98yXe3bNxjzwDhQQE7vVP4E0/AQ24V9yBe/RPUaXTcP87C/fWN/CuexRvyvROUoM2Ldz/zsKbvLe/mgLc39yEc8qFaAEqko13wd9Qjy9EPVmJ97t/obLzAfB++ke8n/8FNKicAtz/voG3x0G4/32jfVyX305HUuVN2gv3/g/wHpyLN2lvVG4Rzn9noUdNAMA98VxSf/gPOhzF/e8b6J13x5vxC9zrn0QFwiDAm34CztUPgxA4t7zcPn8X3rDF9VxN4Kl7l9QmQ6GQ2dzcLIuLi7cLJc3AN7n1d/woCYVCAjB+tNx5LCGMOrQvbXUrpoU1ZRoyO8//LcActxtCeTDnFah4G6qXwbLPMKbsD5UfwbqVAAihMRbPxzjjEnQ0DzHj5xjBMBgm4u7ZiHFTEG89AxvWIP90F+onlyIAc/LeyOIhABg774YcPBJZUIQ55QCMVx6GZALxr+dRA0a09RMpMadMQ+QVtSGUOXYXjGGj0aaF+tdLiOPOgY/fgo9mIY84A3XT8yhpYowchzFqZ7/PVgBryjREMAxzXkWOGANawfz3M/gPGvQf/oOorIClC+DiGxGBINaUaZCViwBkySiMnUoRhuHXl9sPY8gozAOOQ511GVqDLC7BnLgnAo216/5QX4Oe8zJ8/jGIntcDDZ6QzrXrxSOBQEAmk8n08KWuqKjolcS+LeAbE6bSrIsCPMBLJpMuoBZry34/btw1Pez9flNj1B3/I9J/FsxBPnAjEpDKQ6ds+OEvMZ6+A1G9rO15+eL96PPKUDPORR48A3XlmXDmH9DxFsQZeyBbGhBC4J1bhvzZpegnbu3YYvdxvHA/lD8LR5wGI8ag163YdH/xqTrTT0RO2gN11gEY89/zqdmD/0AXD0ZbQUTmOSnRQgIaI9aMcd/1qENPQSycg/HCvf7YM9iaXwQNG+Dhf6GsIIZp+lRASJSQ6B7om0aj482I0y7Ge+NJZJe+ivdeQr78cNsgepwFAat14M07q+M1gA6Hw14gEPDWrVunAC2E2C6Y+k3yGO0sGbiAAziO47inrBAvtAhjNT0x7XT4ojt85frM36HfbcJ74vO2ZwCE1u3PCiARQz11O+LcMlTtWuTbzyHHTER/OAujtQEhQKKRs56EQAiG79ReWw+L7Z54HvzlAWjaCJ9/3KmfGej0U2vE2F2hdj1ywXu4J/0c75d/hePORux1OHrSXv5zex+KersR9fSXnWvoStnSgoy+61rkmb9DPL8MDp7R9rC++WXUO03ww1/3vAqLF8DbzyEu/x/asDr39fLb0e82of/5rE8MelgLjVB3NRoPBAIBB0hJKR3LslzSBKjnRrc9bA9mWJFGUsAGUrXJpP1a3Loj8xV34hHo+RovPgjnTkde+qNuDXR8VgiQj9+KtCzkE7chlAv1tYiRO7ULMBr0sDEIBLqhBrRGSwMQII32VrVGTDkARk1A/XhPjKaNnfvUof0MCAF6Yw0iNx+dnY/IKUD0K0aMHId55u8Rw3b0H/zyU2TZT5B/v7DHSes0fgHG03egjhyFen0m8sLr0cEQoBH3XIu88kx4/5VNTL9G/P0ixOCRcMI5nft+z7WIc6cjbvptmsp3b3c9wY+uX536En/9UrFYLFVXV+dAm8y6XeCbRtQMRfVIDzRd7J9WiVn1WF905VXbIDsP8vtDMAyAaGlArl2BrFndI0XrWGT9egQCuXE9AlDP3IWYsDve727BGzkeZ7+j4Tf/QH08C6qXo1ub0KX7446fih40HFoa0xULxH/+iMzrB+OndqJ2bQPMyoGC/uhQtG3A4tVHUa6Luu4xeO8V1MxbIRxFNTci3njSr7puHWLWk4jZL/ZEyDu1owuK4f1WdPFg+PhNRFolIABRUY5880nEqiU9LoAA5MZ1qJv/iFEyslNbsqEOsXYFYuP67vOYRsFnWswHAEcI4USj0RTglJaWeul13W6wPSiqnjFjRhtVDYfDdiAQcJOum3q8ybxNp6lcZ1Kl4fqZ6NfWoo78MRqNOPUieG0d3oNz06qUDi/0oFPRaDLinJz1JN4tlyOP+QnysQUYNz6FXvklXH46QoN68B+IvQ7BuOc9dONGeO2xtnrl6mWoJ/6L/M0/8HKLuultZNk9fr9++Ku29sSGNehLTkCOGIu8/wPM+z9EDN0RfcmxGPVpCt5hqLojYcrwipm6NIj6GtQrj2De/S7GX+5HPfwvhGN35uUzf7RAZ+rvUJfx7F14n7zjz0um+t/9G/HaOvTfHvd53I7zJ6BBBiovXGF/5DhOyrbtZCwWc0pKSryKigq9vf2YxZYa3Ba2/rKyMlFWViaBMBAJBoNZtm1nAaF1uwT+XSxTUzNfsJIGuriknZo0N0AkC2Fa/m/PQ9ZWo8wgFA5A1K5Bum6nBrUANWAYorEOmYi1M8u5/RAjx6EbNiBWLkam+VuNwBs8AlE0CBbPRyRaEaEwOq8I1q9GB4KIgv7oxo0YiVYAPCERA4a0t9nSCMEwwnUQTRv9sQRC6NETfRZi8QIMx/bfzS8CIZH1NWjDRPcfjKivgVQS3W8Qwo4jM1Q903dpoMdMhpSNXP45WpqI/oMQG9cjUjYqJx8dCEH9BigugYZaCIQQloXcWIMW4IVzEFk5iA1rYOAQMjRbp5KI+hpk5++Fp5PRP55QGXsRiAGt6b82vsyxzTC1N0i/PRA1AwZg4SNrFhAFImXDQxOv6GffJbSW28fG8T1sCTQQE2b14EpxfHPciQEtubm5rU1NTUl81m2bClF97ZTSFTLSfwpI3js+d2pEewMTiECD0CsKtL3DduzL97A50LBeBD+7Y6SxZ8LIW3/m/Nq305K+q7VW28lq2gm2G0XVWou0g4oFhFomi2ejUu+3TSr/HrY9pJe9WQY+yPs4dRT+tu9orb1trTv9VlFUIYQuKyvTZWVlGlACtLPPkZiX3kKPCszvoU9BA/raX8Cc1wG84cOH66qqKt0X1BS279afAd/WIkCEwojioX3Qhe9hSyAAQuG2n1VVVW3ybV/0py8QVQJSt5FRzdlnK17ZlL76e9jucOihitvv6GTF6qqq3u7Iul0RNa2iktnZ2YZWrW3z0NAgWbf+++3/2wINje3/VxoRjUbNWCzmu5r1EWxPRM0MUra0tBi6g31JyLTl8nv4VoDoYAbSvk+xKCwsFHV1dX3Wp77Y+iHNo7b9MED2VU++h27QlWhEIhEBUFpaSkVFRV90absiqt7UL/k9Rf1WgehiWI/H4zoej1NXV/ed2PoBKCoqIh6Pg4i3XetKUbOzNUOGwLddbRWNeOTm9HxPo6mtlbjetz9CfMMGRV1dez+F0U1WEkVFRbq2trZPJH7oAx61tra240/Ap6hGB4q6/36af94vsLdj574KFHqCF25y6emDKh6mmXiiQcu3+1tDornnr3DjPztck507HYlEqK2tFaWlpcydO3dbmtV7DduborarODp8m0L6VDUDUkIzgpbt3LmthRwleOfJQI/KmrFTPXaYIfj64of2/Wa/dj09g4kAKTrNf9etXwihCwsL2/7/DXVls7BdEXXatGm6vLycSCQCJNquSwOk1f5cZtK225ebdovzXIVhyq1oVyHkJpAovdhfdQxaa5JxxSP/cvngVdj/GDjwBIOBQ9Naom01N1ojpMaw2sfhywu6wyNa1NXVUVdXJ9Km8O2OrNudgSoqKtLxeLzTtYx6qq2ke6W17lQ8R3e71rXQ5W+vCvD4zQ7T8j3mvOr0+r1MQIDRQ9nUGHpdN5pH/uVx62Um82Yb3PQbg6NHwuyXUmlX2K9Wb/d22oXZTOlBmAJg3LhxfbLtw3ZG1PLycmpra9ti2zIgDI00dJeJ0gjRrsW6+5oUfzg5w7UK/17Hkr6zeqnH7060qfrSTccc9fBslwJw97WCZFyyU6nRq3cy7wm56UIv2++5bkHK9sNjDj7JY2al5g//UYQiXieOuLdj3OwYRGYNOhOKDPg7ILqysrLPhKm+EEl1h3/9ThgCwxIYFhhWB1VV+ouvXeNy+1WSee8YzH0r5XNsunPRKGa/mOKcAxRvPWVxymR4/D/t1LHr8x2L5yo21kgKB0J+odzss50KaWrUQ2kjPL2tq4e6Xcev5MM3BA/8XROKQCTbr7ax1uP8w2xiLWqL49tSO8IA0+w4/z1STTFu3Lg+Ew23K6JOmzaNwsLCbuFRPVMjgRZ+KRpsMnCYprHOxLHTXunpexpIxD2u/bnLRUeZ1K6xAEnKNrn+1waXn2qTSvh+vrrje23vax79lwca+g/WPT+ziQJdWJae2Jde1tVT3W7KR6ShO2ryCmHmrZrVSy081+OyUzzmvGry1/N8Z3stvlpbkKGoHee/M+GMx+MUFhbynaGo5eXlPZrhpATTbC9tX3SHr37UBJ9v63pv1WKHH01WPPU/k3Z/iUwRvPpIgFNLPWY9mcJ1VDeKopTm3ut8AWXHiXRud4vUyJeWeyptM/u1KKr/13Nh3yPh9nKTETu53Hyp4qNZ/gf56iMGT9zm0B5e+xUoqgSj0/x3Xp9IJEJm3bZ7sFQatieiaqBNzdGRpsq0wj9TOkr9GT7qrCv8rr75pE6HRQtaG13O3l9RvdQEMj4T3UvVIovrfikpf9rpwtdqnr7do3Gjj+A7ThTpmPbe83dSaqSv4elWOo7hq/COTpqi1q4V3HgRHDUyxR1/Fjx4o9lhfL6gtajCQWT4+q3lUaVAdJz/LnrUDEVNj6dPtv/tiahpvl9041EzetS20mXrQQhGTzLJynN58QEofzoFWpOdZ/LccpOTfpXkhPNStIeaZ4pinyNSXP2ww8urBQefFGyrct1KhxsvcrjxIoE0/MjfnIKtXwPZte9tY9jqqgBQnsa1NW4KHNvv14Q94L4PTF6pDrF6SRsD31ZSSck918nOEupWjcEXpDY5/5ChqFuMCPmmYHvb+jWkpUjRrkcVhs/EZ6ArMy8AJGTlaNavsrj8NI+36jWBkCQYNpj/XoCDTvRopzLpeqTm0v8a9B9spIUb/17lXIfzD/N53v2P9ghHNa88InFTGkuDqXsXsi71JgUPpISA1oR7ubApIXCBJ/7ncP2vfbYC5S/Pm08a7JfrUbKDYt0KyeR9XI47R/LGTIeDZpi8cL/Gc7+Gs4QUm53/SCTSpqL6Lnj4C0DU1taKSCTSWeqXohNflKFGbY9ozcI5LjXV/pZnJwyql2lGjEs/oQWhaIY/bZ9IpQT1NYr+Je3K7OaNLn/8kaKxziQ7T3HRTZLLfuS/m1MAA+sVC99QvaJOy1oUQlqd2szA+pWCzx/3eqWYN0zNzscbrCRtbFCdmFz2O1pxwfWSlK35/QzF4JEGR5xmsLzS4YjTTBbOcdmwxu9Gp89Cp8PBt9AHn6K2P9PTblBYWEhdXV2fCVPb1TKVdhNLK/w7TIzReaKkkRZU0r818NBNGq0yVwQfvekwYlwg85PDTxPcc62mvoa2t0aOdxk5TvqLpTVLF7r85ljN2hU++Sidphk8QnL6JYpk3GP/owO0LoM3H+/ttBib9PpKxCRvzezd/h8Me0w8Pj122fljA1iyAO65ziUQ1DTXS6oWKR77DyyqEDx2i8eyzyCnQGemwh+91jxxq8PkfQSjJlqb/V6EFG1zDhmnlA7r026J+m6op7Kzs3VaPdVpyBlmvq2kkbaNVwA+eacj2mpuuVTSsMEDNKapibXA/scoOqZEmvELQSBkEGv2+NsvU5yzv2DtinYkXFbpfw7TTzQ54oxgG/UTknTATG+L7qFsZR3pXrfLMe2jD4WheIjB4JECKwg5BZLRk6Cgv2b0ZMgtbN+SfeFfM+sJhxvOF1x4lKB2rdtTMpm2uRVSI832Nei69cdisQyP+t1RT6X/qztv/V3Nj2nqoDVCa6qXuTRs6NzVZMzgzz/zWLvC46eXe+QWSM7/m9FGWQqKPY49S7Jkvss501yeuM2ipbFzHRvX+VmZO3G2wqfoPZlFv8niN627SdwA/UsUpfvDsNECw9QU9Bfsso9B/yGwyz4GhQPSH5f252z+ey5X/liglEHNaslFR3vEW7y2+exYwP8+O5qCe9j6+9wHbHt7T2khhI5Go0C7vb+rU4rsQFEF0LgRepqr2S+azHtXcfE/NDWrPRZ9AnbCn+WWBsnFx3h88JpEq56HGW+ROLYmEOq4zaXd3Lbj0rQZOOjuYgfw4esGn85WjByvaW0UfDHX46ZLXD6dLfjnJSkWzBGU7NA+ZzNvFW3zAPDlJyYVbyn2PapnuiQM0WX+O9/vKEz1FWx3x+na2tq20IYMiC7+qBl+qp0jpdv/Mr9jzYK/nCU7XQOBkxLMeWXzG4bPeuk2bjhD5KVBj4lxvynIfJiCrjpMX8ibdqzHdY9ZCKn50WSX5Z9bLK/0e/z5R/7zQ3ZsfyuTUatLK5v89oQAo0PoXld+tq+RFPrIw993nm7nAnw9amfhKkNhBJCdJ0Ao0JtCvK5LsCVWyr8/5QCXQCjQ+Wnh96c3FLUbs91DG71h6ny9pUYjkBIm7+OS109T/qxP5hZ9IvjZvg71GxRNGzsuWeedoOPVI3/sYgVg4l4u9/w1SGY+e27f503bfm+GoqZPu+nFqLYt9AlF7QzCd0rp0JM2CiN8yjBstEHZPTY3XmTS0iD4uqz12F1cTr5AsMu+hr/UGUFEa7ILYPrJ3SXvniDR6vHByz1PYSRHM/UHvdM7GqZApSm7kHDqbwQlIwXlzypAEs3RnPdnwW4HBDhtisfShXTrX5uSPn155HhJKCzY6zB44rb0rZ76orUvI3Sa/+6jT6un+sow1TcUNRaL0dlxWmOYHdVTAJqOuvIjzwhwwHGKH07wWL/qq09WToHigr8LdjvAbJd8OzRUnSvJPrR3de3kSj56rcMFDcJw0MpiwFDN8MMk9b1idgWraefJZ81UFA0CP02Xn8/4sw/gHxe7rKjsaJlqhw3VmllPKkCwfrXm1Uf8dq//dTqTNrApq5KQGsNo58ul0VkjHY/HdTQa7ago2O7QFxRVpAfdBsLosvX06B0viOZIfvvvFJccp9GbZAM2B5o/3Oox5YAACNEjCrnpstlatJ+VQKW36o4QjLRix/MRAlwEdg8USLdnNepyQ/Hqoy6zX8xMhr+jzH3TZO6bna1uXWH+bJg/uyNX3/VZtUmKSmbrz/CoPUj9aT9iv/t9ANvdzY8eBtrNwzxNNHrySN//aJMjznDZ+hTymikHOhx8ktVmAPiqRZBqa9q3j+s297hguAUhdfti9/S+dnq8/uHrXhpJOyhXybA6W6LMokvpYQZ6aBNo855qd1HsPq9tzkR9pKrqC8fp7gPdRChEj94+QnLFnSb7H5PJJbspVXZ31fZv/ykRwvdq/jpe8VLH2xTBPnI2Iw2NMATBUKxtDALHF5E6vGvo5rZp6HhdeZp/XqK3cky9H/sm5xPanILaCUX3Jaqrq6O0tHST7MM3Dds9FKWoqKjbSI20U0pb2QxF1VojDcmRZ2zlhy0UQ0abX4uSZooS2Vh6LQiftwtnNSMN318hGG71/y9B6nZJOVMMGtFY+Dx4e3nuHo+lC9v5yW0NnqNxbNVWOlJUQ4DZYf67sjPgU9SKiorvhFMKtPM6opM+pW2nyzBJmX1105MyZtetmzAhNQFryw4avQGtDQzdmhaeIBxpINY8BAEEQq2+BC5BYndm+LRGEk8PU3S6/sVck2+O/dP8dkb7sVBFgz1eWhX25zfNo+qO898DovZl3inoG6lfd5X6RZt6xF+orjFTPYHWGbm0d4srM2HN22jrksR9t2UJ4UgjhuEzA8FgO0XVOtmpvYBahisKM6qGzuPZJr3aDOh205Mdy1zrzKN2m/8OUFhYSP/+/UVlZeU3289NQF/E9ad1Je0UxTC66/EyPNymwHOhsxJl8xCO+o9uq61L6lZ/CBKCkUZfckZghVrbYo9cku3taU1QV9Mqd+imcdBaM3lvD+VuH/7PCup2/fEm9KjfNtiujtPl5eUZxXGnG13TTmbCpTdH/JLxdn/N3oBhiDZpf1uA1DYCD2lIQqFmpKlBCwLBdmEKnWyXrAGhYmgDX+IH/K3YH/gRpxscfvo26VovwF/2jlK/6KDk76qeikajuq6ujv79+2+vDnaD7e443ZPzbdckaUL6Z/xsDqKexwEHZKrdMlhBRZa2Nsv3bg6EttGiPZQlIAYR8hYjjfFobRLNqiMe608g0IqUGiGaCBIkO91D0/sEKXcku60GhaHq8WTRV+rPtgKDtK2/I0Xtgqha+9tfOBzW3xUTqu4pIazsgqhL1mvuecjbvOCjYb+fbs2ESR552O0VomYMmh0/gqDRihBJkm40/cwQfn/0i0gxHieVTU7uSpLJIgJWq0+ddBWfzBvBh4tdhIbJQ+Yxb/UZIHxzQv/sxWxoHt72269T9yqyYFtDdZ1Amu1bWldbf0enlO+K1J8JZ+hEVX1/1PYJaIlLKpbKPjGBCMCy4qAh5UY6XO/HkILPWFW/c/pKFus31iMMcN1csnNWUVc7JU1RIRrdyNKNk6lYIpHCpX84ScVSX6ARwmX8oA18tnanDry6JjdcQ1OimO2tUxdkVIJ+u1J27kEkEiESiVBRUdE3WErfZPMjGo3SPT9qn5mRu4FHmAG5S1jfvCMdlyw3uhGjxXcU0cDG5hjCBNfNITvnY4QhsKxWpAF5hQmkEhiWZueB77Cifte2ALpdSt7gyw17dvBv0JTkfUFNy3Ck1bNpd/tAmmftwdafpqp9tvVv17j+0tJSCgsLRSwW60RThaRTXH/fF0HCy2dg3rL2nAMGtDiFDClY5HvDmwJIYhoOrptNVtZKpKGwzJjPY0fjaSFRMGFwOcvqd0OaYFk2/XNWkVC5bfUWZq8hFIjjiYhvyuzr0l2Y2o5o0jNs17j+ioqKtvjwTp1oSyXz7SmtThGDc5ZgmF6bVLyuZRw79X+/LW5fyqEU5FfiujlkhVZhGh4WCaQBpkgiJAQCcSwchDQQEqaNfJD56w5uG7NhOkwpeYkVjVP6fMxdE7xlICNMlZaWfnd4VPDVHR23ftklrv/bAsua9mDKwJeoqD0qfUUQMWIEAzaeDoK5E4V5c2lqHUeWsRrTSiJcD2koDByk1Ow64HWWbNwLwxIEjBhDsyp5u/pnbeM9ZOjtfLThWAyr9zrhbxq66lEzwlQikeizDm5vpxRdWFhILBbrlnF6ewfT9aYkVT5Rs5GcYF3btWWNU5lS+KJPVQNj6Jf1CQiTkK4jYMYRjkd2ZBV2ogghYUrBC1Q2HIAw4PCSf/PBuh/6AYyGZmzeu3jKpDk1CMMQfT7errldO0I6Sdp3wykFX4+azpTS4aJB53Dpb0ux4OPG4zmo/51t15Ynd2NS7qtIE7TMIiJqfGEw5REK1iAdj9zIYuLJ4YTNVgIqiSOj5AbrGBX+mBXJKQgTsoP1HFp8K+/U/Qxhib4Z36bKJrK/9CVsz62/zYetWwIK2X276SuIyHoSKgednhqPCE3OAEZFPmK5PRUwcZ0ghcFVCDEY4XgEjCROPEpucBnS9cgNLCKe2o3SrGeZtepApAFH9buB2RvPQBoSgeYnxb/mxQ2/A2m0UQtT2ChtoPrs+C8fenCc1gClpaV9dmjvdhWmMn+j0WjnuP4OknVfF1vkMTb8Hobhpa8JPoifwkHR/2IaDtKA+bEj2C9yPwiIJ0aSF/wcN5lNrvklwlGEqcUhl6GJmSxIHk6htYqdzVnMt49AGnBA1v9oTA1mtbtLm3tgltlIQWAtGEafz8Gm4vr76jA02P5bf7v3VEcvv3RwXyef1D4q0pKsZRL7hB7AtBRGALACLEgdyQGhuzAsWKKmMUU+hyE8mu2x9LPmksrNI4dFiJRCqgQytYHlq2PEZRHHha/mnfhPEZbFsMB8fmDdwvPJyzEs3w80L7CBkcFPaBDDO2Xe7rNidhbsOuZH5TsSiqLbolA7UlSx/TOTbK7YMpdqduFg+W8MqTAkzNfHMlm/QK5cjzaCrEuNYbhbTqs7hgIqcLOzyM5ZjHQUpmuT0/w0lc6hDJZfMNF9mQ/UGYRFK+fwY55JXU1K5mIYkCfXUiqeZTEHfGsEqi3s7v//h6KUl5f3nBrd+BYIEJ2KYK05kRhFHOT+G2EoMCVviIs4wbkcYcJ8jiG85F5aGUu+W4Ercsgeuggr1YB2AwxRj5IYcCTHpq7kPfUTHDOLHzqXUOvtwALzGKQJBWI1B6n/8L75E4T5LRKoDOjDgNMeYbtv/T1K/UL4qSf7oAgBIVqQQnW791HgFPq7y9kveSdSaBYHppObWsco512+sA7GXfI6UkAgWUckuwZrYBNZiSVI1yM/WM+oSAPjY6/yTuA8piQfZ0rr4zwW+gdCCgrVco6LXcZLocvAMHvun/B3m+0/J6JTjGw8HtcFBQWbD4P9hmG7q6fwpX7d9aoQuk+KlODKIEOceeS5qxF46XsgpeDJnOvZo+lBdm99CCHg+ayr+GHtRbgyxEpjT0rsR4nrHSgqegOiGkO30C8+h5boYey69AoqjJMwtc2pG37Ji5EraDKH0d9ZzGm15/Fkzt9xZATRbfyK/s4icvR6kH0zN7r7ukEfktntiqilpaVA2n+uo8I/7XnfZ0UGWBPalX7eKnZvegiTVNs9JUPcM+ABjl13Gbs0P0l1aAobxBj2r78NZ9hRDGu8l/hOI8FQCA9EUJDTuoCGmgAsfZd3cn/OT1f/mDo9nLfzfsHA1OecteoUHiu6hVazP7LT2GFIch67NT1Cwiyg1RyA7JM56UY6dX19ve7LKNTtqrDLzs7uMduGFnq7JiXr1j4AgmWRPdloDeO41b9jXsEJLM3eB4B6aygPDL6DcxafiDMqzAvFV3LJZ/vRsO9LZH1USXTn5X4Kx3QsVMrMo1/NS3wZms6kuqcZVv8xN44vZ0DiC85dPIO7d7yf2uCO0OZ/6tE/uYR9a+5kcd5+fJx/Mp1pyPZFDi26BfmIdBTqd2brB7pH5Il0UGpfFykEzYHBPDX874xtmMUpi88j261FCM2i3B/wavGlnLXwh+QnVjMv9zgGfvh3EkcPxbSa/fQqHpAEOT5JVtNCnIKJ/GDFDczudw5aG/zq0yN4augNrMzaI92oJj+1mh8t/hUHVf+DV0ou5bO8oxBC9vlcdIVMIt/vgsJfl5eXi3TGjc5Sv2STJ+D1RUGavDTiSub3P4ELPjyYvarvwZAebwz/HV9mT+e8uSewJOdAVP5zZA1e6idtSRfVKDEmx1Bmf3Ze8jDNagCf5x3Grz48nNeGXsqComOQUpPt1nLCoj/w648P5bOio3l0zH9JBgo69EP32fh9XGynJekjJvsUtrtlqi1mquuH2cckRAiPgS2f0S++HISfp2lR4Q+4dfeX2W3lo5xfPp2BTZ/z4KS7aWYAp7o/IzAlAQ5tRacEuCCLNdKqRW5Yy4J+x/DT909lzqCf8s7wXxB2mzn0i2v40yvjCKVauHHv96ksOhSRprABFWd4/QdEnY1pbr4vyGnnxekg/PYNOaWPju8hkycMIJ1q8auey7TtQLI+dzzj1r7M4Z/+mZX9pvDpiBk0RwZw634vcuiCa/jNS3vz7pjzeG2f33PqhLMRrV14x40CMUCDp2GAxqmKsMeie1k45CheGX8F0774Nz/47HpsK4u793qMxQMOQAOGctlxXTnjq1+kNncUH406A9vM7imN2naBnkyo36VTUTKfqvAzTndIQCGgD46A7wICBFSWHM6SgQcw/dMbufyRnagq3oOKUSdTPv5ClvXfh9PfOpPs0g2IpIJklyoWAmNAeEAeBFpiLB+4F8v77cNlj04gJ7aW2RN+zgu7/wXHiDB8w8eULn6UnVc+Q+WII3il9HJaQ8WZ3tBn2iCh6bLZfqcoKnTN2tV2SfThFHSGgJvEMUO8OuUyKnY8mWPLf8upL/2UlBXhixGHsPToaZRmPwqtXd+UqIUCeaQCpdFBiUhoCtcv48TlF1BXMIr/HP06sVA+B314Pbt8+ThFTcuZP/oE/nvkK2zI7xyf1bfQuR/RaLTPT0XZrlv/tGnTKC8v73ZDoPtsm+sMmpz4esYsf51QspkvRxzEvUc/xpgVr3Psq79h0qqnESGgpft66ZgGS/j3/VOFIAnRVD3zx57Iun5jOeHlCxlUswCBZumw/Xj45PuoGrQ7kEENhURjOglSVtZ2G3VX6JpEPRaLZbZ+8V2I6xctLS0CMqENmcH6QkSfKMq6gaA+bzhzdj2LknWfcsTrlzNo7QIWjzqIN/a4lANy/s6gxOc9vqffFYjpQCYtTzq9lhsIMeGTp5isPQSKdcU788KhV1M5+giU8A+AKKxbwqjl5UhgzcCdqR40pW/no8vJLB28p/pMPbVdt/6KiooeAoN8JP3qwlRvY406JlXr/rxAUVSzmIFrF1LfbwS1xaO588zn2GH5uxz24p+Y+tl9iDMFtPRQcxxYJhAXq/SpRAKxDkhCMNmC/wGU8Nqhf+LjqaeRX7+KqR/dw6glbzNk9Scs33FfZu/7c9YOnNjWt+493NI4t13MVVdczEj96ZMXt0kbWwvbFVFLS0tFRUVFl+C+dmX/1oJAsWqewm7WWEIRMBSmlBhSItMbmNYaVylSSmN7BiIgCGVDJF+S1Q/MUPoISiGpHTCGRFYBU9+7mzP+9yMQknWDxlNVsg9ygscOre9164NGoN8TsB+IDnyrXgEiAclQLp/uNoO1gycy8ot3OfjZa8ivX8XGoh14/4DzeGbGP4lH+gE+Ee246TpxRWwjxBoVdgvgKIKGImAIDCnbpFONwFUertKkPIGDJJQrKJkk+SqkuYe1EMB3JwFF+mvUfnBfZsy6zTLVW2jd6JLVzwQEWS0ej15pYZhmW13dKYtuy/QYj7tsrBfU1HisXQu1a1JsTAjq4lATgypyWTPhEt6efjET5j3Dvq/ewoQPr0UfL9CB7n3RjoAFGnEW0Nwhu/MX2ldsaM3U1+5ColFC8uWkQ3j6lJv5YsIhaGmiFTSucWlc6ZEjoTgKhRHoF4b+BZJBEzXFxZKCfhAOWSA2NUaDjEnWcRQ/+bOLEJLqT11KJn/tZW5TK34XeFSmTZumP//88y5H+GQo6pYG78/VolkOs+8U/PgejRUSWDuZvFnu8YODLMQm+Ye0qCYgKytAVhYMG9pDC1rR2qr4/HOPyiWKFdlH887BR5G943z+Ye3b47bPUg0lEqEUNKXrsYEvAQ9CiWbi0XzmTj+DOYecS1VoFBu+1OTPdRia7TI0X7DzeMFOM0yiEbmZMWwJ0vOnFS+/rMiebLByruKZy+DU21wKhgiMgEFv2IOuqsJoNJo+yaY36/TNwHZF1E4Sf9t4tW8Z6uGAg45Qt9zlnf8p9jxT0rpRMu8pj91PM8kdKHn6PY+DD9J8feWJICvLYPfdDXbfvf1qQ/2uyMtEz/UvAb2n9pE08zV8KiCmqRk5gdf2Po9XBpxEXnaUHWJwXH/F7r+U5Ob2nK/w63onaQ3PzVfk7W3x9J2KopGa5hp48WrNkVcoikZtOYFCV1yMxWJ9rpLZ3hS1B/WUSHtPbX4uPn1OU/WxRe4gl9H7Kz5+DCYc5RHOM7CHGbz7rsN++26Oqn5F0JBfEEBFRiBrlnS+pSXPZf+aaQMfILe53r8m4J35h7D4xF+jD9iPoSUG/9vbJCvL6DLqba871lrxymsOxliDL95Q1C0XHHyJ5q2bBa0bBXasd15qXZ+JRqM6HA73aXr0vgju8//TRjgyp4Zs2vQsBex3niSn2GPBcwZDJmmcuMGHD2iE1PQbKnnifY2md4dFbFVJd1TvMgOa6VREi+aoly4mp0i2X4+FmXDfg5z94KGc87MIhx4S7Iak/qi/ib7CsxWaaL7g/XsE/YZp1i8StNQa7HKcYsgu5lfyntJat6UK/S4koNDl5eWZwybSaUB9lYoUGU+hnkMjkBCKGhzyO/+deU8Lhk/1WPC8oHmNQkhB6wCTjz/yNe3b2pEYQBz7G7zIMN8ilS66FUgkEY2uv/U3AYX7kz8gb5v3Yct91JSXO6iRJvOeUjTXCAZPVCx8UZBf4rHvuQZiK8JzOkKX/Kj/30ehirSHvwZISTMpW5sByAmQ9gLQPRYh/J4Om2oy8WjNxpUGoPAcwbt3ahBQOEry2Nvqm+k4ILPy0WVPoESBL1S1gGgBvXo5WhemrwkYtF+fWdme+kATyoGPHhLk9PdY9Ym/vIf+Aayw3OT8di89198hQmO7Q1/ZP0RSsV5vqAYgL9R7D7Rpv5DkDvQXIafIZfFbgvVfeAgBG/sZLFjgbfvtKU1izLGlqFtn4RWMSlNVDR+9h87ZCZpANwH9dtrukrHWmjkfeCSGGHz4ACRbJFppGqolpScqSib3fssXPbDOmXNQvyse/rqioiITLk0zxiqxdgVoRVE4E1S25UkMZkkO+4NGeYKWjQZaS96+zX93wE4GD7/hsiXxX2sPT3msWeOyerVL0vbQ2kNr1XakjdYqXXQnxJejJ8HMj3CP/BmqVcJzz6FHToNmgWjWEMzt0pbuVE/34t/r3m7X4rFp0Mx8VxEIw7ynAQQtdRYFQ5W/5W8Nkvagok2nnRRbnNhvEPoipQ+ArrJZIZI2as0KiiPpz7iXZehuJrscq9BKAoLV8yTL3vdAwNosg0Vfqk1SVa0Vzz/vseMolylTPA47TDGg2GGnnTyuucZtWwnH1VxZ1sqwYUmGDbMZMzbOxEkxdhyVYMfJIQ779D988NtZKBlBBYeh4wGfR22Nd2tz3rwkU6bEGTbMZuTIOBMmxthppwTDh8eZMMHliitSeMpH3A8+cDj4YIeiIofiASl22SXFD3/o8ORTPSOq1pp58zwa+0vevV3gpvwlFYbmsD+CFd66uUW061Ezc9GRR+0r2O6ZUjLS4wut1pcIBV/Oo18QIpYfs9S7Ipn2S4O8QRk3JcHbtwEKSiaZPPxK5np3WPSlx4wZgh//WFNdbbJwocXKlSaHH65599325yxT8oufh1m9OoDnWXz+eYgF86Ms/CzIWWcJZs0yOef2vTBfnY2cuDvqyPPRzQK9fHGnj0QI2GWXMBMmBFi9OsifrjRZuCBKZWWIl16yaG4RXHONwcsvKb780uWggwTjx8OiRZJVK01uvdVg7TrNa69satfVPPqWQgiofKOd8E39oWLIJAMp5FbMqy9I5QcBBCoRw0MnwU87OW7cuO/E1k/HmKnbVrfU2MKo0Z99BAKGZWcEp96VQFRy+OW0GQrqlks+e0mBgKqAZEVVz4LVrDcglTLYd1/D1ygAubkmN95oMW5cOyUWQpCd7U9PKAymIRFCEI0YnHqqb+GJx0AIiTm4BHFuGbU5U9Hvze4YvgBpfWlWtt9WVpZEIJBSMm6cZK+9/GdjcZj5hCCekPzmN5J+/UxCIZM99zR57VUTT7k97hKVX3hsyBO89R/QykfSwuGKfc+VaY3A1uc56B9JG2lXLiGpjaqM91RfndoH21+Y0h1PRdnomZ8y710EglG5+B5UUvSqCCkYNsWg9MQMQgrevQNcWzNkN4MHX0jznF1gwAC/+WOPgz9e5rDwMxelFSC46CKT1tau77QTkQxPeeed/hHsP/9FB8oZDHFH6ZN4q9ZDl62yJ9u81pqqKs3rr8PwEYrDDhOEQhq04MijFM88kyKR9HeGcNjgZz8Dz/O61KF45FVFohWqPvZ1tdJQHPEn4W/5vZzLTkXA4KhGx5phXRUblLn0O7f1074fq2AwqFa6xofii0/QjXWMzmWrv34hBNN+5esJAVpqJXPuUyA0i4VgzdruQswxx0hOO82htUVy3bUmkyYKxox2KStLEbA02dlGFwGq/e+8eTYnnOhw001w3d9cLrnEN+xp7TuKONnFGPc9g1q3plu77XVpmls8/n2zzdTdFWPHKmbN8qn3j88QjB3rsnCByfEnGAwoVvzoRw4vvphi6lQLw6BTncuWeVQFBbP+Kdrq3/00xaAJX42aCqEJm4risEB/MRfhecyNiwWZSSgtLf1OCFMZUICybdu7q8l6F+Uqb/aLFIZgYIStPhQhGDU48sp2FuDDhyQt6zXD9rR48NnuAohpGtx/v8Unn3hcdJHL8OGKpUtN/vxng9FjNE8+6XZ7p64Wpk51OO44GDva5x9/99sAGXPt8uUuv/xViqee0vzyjzks9UZucvA3XK/YYQeH11+Du+8SvPO2xYjhPsIXFUk++cTg9ttd9t1XEYsJHnvM5KijDHab6rJoUWdq/9BLmg3LYGOVT02LRir2O9fPY/VVD5kYmePnvNIV5biGbPnjGnsJ6e3gu5LDXwN6+PDhmSh4755VTeubMD8Trz8OCCb1672aqmMZVmow9Uf+Nunagln/Ukih+NwV1NZ6XSw4gJBMnhzgxhsDLFtm8sEHLief7NLSIvnJT6ChUXXShYZCmltvFSxfbvHXa4MMGWJ1qnPkSIN+/SSfLZREIjBmtEF3yxGA4KCDFYu+NHj++QBHHmlhGEan++GwydlnBXi73GR1teaWW1xGj/H4dF6A448HpXyF/OrVLgtbFe/e4fOl0lQc/WeBtRU66e5FMy4vTTTff42NyqyIOWJzerHtBtudopqmqfGjihTgfZY0XhIfvI7esIbJBQJLfpUJFhz4a5OikT7F+eINk1WfaIbtbfHA016n7fLtd2zQdBKapk61ePhhizN/4tLaKpn3SWf1Vla2YMoUCyllj7pQEBT56uH0X7HJrX+XXSwK8n1fWqDDfc2ChU6bzR4EA4pNfvGLAJ/Ok0zd3WXRIpPFiz3Q8MDziqoKg2SLT033PUsxaHxmy/9qiBowYGyugHWrEF9UUJky3rJtOyNT6MrKyu/M1q+XLl2qCgsLVTQadQGvbA2vuFon9FN3EDU0EwvYar0fAsyQ4OirBYbpI+trNyqQik+T0NjYTlU/eD+tW+9G8SR77O67wAUC0JN1aYs2dzJ8ds/+Ahnk9B3Fu94XvPVW2lehS1uhkMkRR/hL5bpQU+PyzpeaT57xrw0ar9j7LDONcV9t/hAwPh+Chka99AAeIvWX9eqtYDCoADVw4EBfguwj6AthSluW5cViMQ9w34urhirPfIkn/wfJBPsU+elsvspED9pZss/ZPgFYv8jg02cUw/YN8MBTbhvlMkyD//wnBd0onubNN1369/conSI7UbbM8mzOc6njEvZMdf3hZzyyut/XrFhhMOcDry2EpuO7Cxd69O/vMmaM4IGnPRa9L9FKYIUUx1ztp1j/OkgqJOxVCHgePHM3a5X55tu1yUbbthWg1q1b16at6QvoC2FKp79SNxQKualUyruxVj5E40bPe+JWCoKa0gLtM/dbomDdKJpg37MNBo331U3lt0gc26OiWdDa6lPV0l3hooslV/zJZsMGF60VGze6/P73Ds8+K7jjDk045NfX2OCvTWOjRmm12bY7ap96oqYNDX6fGht9zOiJok6eJDn2GM1LL6faVGue5/Hvm1M887TgHzdpWlrg8Zc1qyr80JsDz1cU7WB02yG2rsDYHEX/kMZ77XHE+lXMbLEeCwQCCj9hkTt8+HBdVlamvwtufhnQVVVVqqCgwJNSOoBzR3Vi5XLPfEHcewO6qYFp/QVhw/c13boCRkBw7F8lVkgRqxe8+1/FkP0NHn7K51Un7yI49xyXeZ8IJk1yKSpKMW68w7Jlmvfe0xx1lE+aUinFffd57LOvZtx4+N//UjiO95Uo6rx5KerrFfvs4/H+bMWXi1M9UtwpUzQ776w4+2wYOdJhn308hg1zufsuzdNPa075UYB7HnFY/JGvJRg+1Y9yEG1S/leZM41haA4qFuB5iLuuoVYEP/7dkpYFQohMjkKvqqrKKysr6zOKKrb0hXxDnkAGEMrKyoq0trZmA1nHFAVLHh/iPi5mnBs1fncz8xoVL6z3bflbD5oP7vd45W8CwxL84mlF82LFreeahMOdv03XBbNLKJEQYpO+Apuaj5tv9rjgfLjmrx6XXtoeBbjpeqDr2DLPag1r17o01AuK+kNxsS8wtbS4TN7TZUVlkGCWx8+fEuQN7u6UvbWwVz/F9P6gHr8NbrhA/bMhfNZl1U5FKpVqxXdgjM2YMcOeOXPmN6IB6A2V7is3Pw24ra2tDpACUs/W2jXv2+Yd4snbUfNnMzlPMipbf0V9oGCPMwxGTNV4juCVGzQl+xk8+rTTrSNmuwDe3rnNTNwmKeomntl0Pd3ryoAQMHiwyc4TjDYkBfjv/xSrFlsgFIf9QZM/RH7tw3n7hxT7Fwl07Tq47UpW6sCrv10eW4if8TWTq9CbOXPmJseyPaDPELW0tFQVFRW5QCoYDKYA54QvvZmNnvxcX/UzRLyFYwYIsi0/zmdrC4bg2GsFwSzFkrdNqj5RzN4gSKV8orDNPezTwpf+JuoG4nGPf/xD4LmSsQcoJp9gooX4SnOTKaahOG4QmGj0NefitDY1nFdt/AtwhBCpaDTq4CNsRvf9jWyvvYE+Q9SKigqvtrbWzc3NdaSUKSBV77r25TXGX3T1iph7zblEDJgxCAJy640AQkBeieSwP/paldeug6I9JE8851ueNu0bqjr8v7vf6Kb8S5PpzH7JRHcdauc61Sbq7ul6O6W96y5FzXqDaIHH0X/xw0q+ypxkihSao4qhKCDwHvwH4r1XeDIe+tsbG2IbA4FAyrbtVCwWS5FG1HQ/+oxH7bNDN7XWWgjhNjU1pQAzGAwGbNsO/m9tomp6XuT641+beZU3ehKDzvw9xwzQPF0DaqsT/Qt2PdFk0SyXRbMMFr7gUV8o+KHnI/7KlR5ffAHLlmlWr9KsXQcbNxq0tHgkkuB5PjJYliIckkQiBtnZLjk5ktxcyM3V5OZKsrMdnnwKECbPPacZMiRJS4tFc7NHY6OksRGamzUtLZLWVpdkUmDbBlr7et9IxCMn26Sw0GPwYMHw4bDDKMFOY2HoMAPX0fz97/6IjrpKk1X0demLZno/zfhsUHNeRdxyOZUqNPP0L2LlQCqVSjmAXVRUlBo6dKhXUVGhRB/nBe0rYQqAsrIyWVZWZgFhICsQCGSnUqmIaZrBD8dZ500MpE7Xf7kf45CTmd+sealOZqICtwI0rbWKW45QKFewx+keDe8JVqzQNDVZZPxZvw5IU3H+i1C/WnP/2WnFpBYgMtqAryYQAuTluQwdKliwwGDyMS4n3NhRYbr1IFDsnafZr0DgfVGBOO8H1MSSH++yhItrW5IJIBEOh1sCgUBrfn5+oqqqysGX/L8x6I0w1aeIij/bRnFxcTAWi0VaW1uzgCgQDplmaOHO5uUjgvoH6m+PYex3FPObNa9sFKitXijN5y+7PPKrrpruzb/TDopQjiZ3oCCnvyacJwhEFEJCKibIG6w5+BITtODd212skMQMCZQLdqtLrMF3lGlYI9hYpYk1CNAdqeLm+uL3I3eg4lcvCsK5X1XK9z/x/fM99siVqMXzEb88lMampi8PWsIF85vtBvwkRDF8ST8B2LSbu78x+L+AqODzyYGCgoKAbduRWCwWJY2seaYZmjfB+HNJUOynr34A44DjWRzXPFcncPXWIKsv5rxQ5jDn/s1lCvHnot8wxdBSKJkoKB4L/XcQRAvkJprLzF/Hm6KH++n/a0FrvWL9F5rqBYqqjwUr5wpSsU2Px7A0P71fMXz3LWc52dS4DKE5rJ9m5yyBt2AO4qJjaWpqWXrcKuPCd+vi9fiIGQda8/Ly4oWFhYmlS5dmBKlvdNv/v4KoAl+vagGhcDgcSSQSWfjsQDjPNINzJ5hXDDPVgfp3/8Q44RzW2/B0naDJE+kKetNHzWcvOTxyPgTDkmSLbLsuJIzcw2PCEYLRBwhyB0mEFhll5zcG2s8FiGtrln+gWfCcZuGLAifZTm0HjnMxgwan/U+T3X/rRIqMETjX0BxbqBkYBG/WU4grf0K97VYeu5zfz2mw6/FVhLFwONyaSCTi+Eibkfi/cd70/wqiorUWU6ZMMSsqKgLZ2dkhx3GiyWQyg6yBkEngo53DF+xk2Mepk3+NeeH1xDB4aSOssDOLuuWtXKPAE3z+qssHDwIaSiZA6UmSoh0kWkPrRk18o8KxfV1nKEuSPwTMYFcBZutYjwwrnGxWNK7VOAmQhiYQEUQLIZJrgNC01CoWva6oWSyJFGhKZwhyBhpt7ixb1SawY0hxSAFEhMb931XIe65jNdY7P/hCXbM0Zscty7Idx0niB4DHCgsLE3V1dXZZWZl75ZVXqu20/lt85tuCqFx11VWyrKzMKioqsmprayNANBAIRLTWEa215bqu+dq48PHTwvav2HV/Q1x9PxQOoqJF825zhhXYqlZBgHIUFU8o5j8rWPOZZtiuvpf80F0N4o2ShtWaDUs0yWZFpB/serxFKCedU7WX7dSv8pj/nIeXgqx+kv47CnIHQShLseBFTcXjgqZ1kmFTNVN/BKP378EKsZUQkpppuZoJWcCGdagrz0TMLVdz3eB9B3yeuj/puhmFfiIYDMZt244VFBTE6uvrbcDVWm83Sf//DKJmYMaMGcbMmTPN/Pz8UENDQyQYDEZs245alhVwHCdgmqZ5zRBj4i8KvLJgXr9+XHYrcv9jqXc1rzZq1qT8HKG9XeR4o8c9Z3isnteF9xOao69S7PWTjlutpmmdxydPeARzYI9TA0hz8+3EGxVz7nWIFgp2Oc4gGO0oCGke+aXD/Oe68p2a3U52Of5vJkJ+FTWUZnRIMT1PkiXBffUR5A0XYbc01t/bHLjmwuX2x67repZluY7j2MFgMGbbdma7T5K2RLEddab/5xCVLvwqEE4ja8iyrKDjOBZg7p8fzL9vuPhDiUztpQ49BXnxjYj8QhbGNbObBTG15T5r4MnfOURyNeFcQfUCWFwuSMV9ZNrnLI+jyswe0b5xrUvFTI9dTzDIKzG68cgaqPo4RfUnmt1PNwlEjG73BZr/HO2y6hP/Y8ju7zJ2OhSNUqz7XDByd8nUU3vPk2qg0NQckKMZHhR461eibzgf452XWEng3bNXyRverIs3mqbpuj41tfGFp3hubm4irc9Oaa3d7a0z/b+IqABy2rRpsry83AKCpBEWCFuWFQQCjuMYgPnM+OjhPwjZvzBz87P55dUYx/yElDD4uFUzNy5wVdfzPdpBe5pZ/3Y46KKMA4kmFVMsflvRvE6w6wxBICJZ+KLL4nJB/WpN7gCHkXsaBCKw434Gi9/2GDhWMmCcBW1qU82Xs1JYYUHeYEHVxwonrql8zTd/9t8Rdj4cRu5pUb/SpfI1GDxBM3w3C9GGz5rXbnA45LfWFvXGAogYij2jMCkqEKkk3kP/RNxzHclksv75VutfpyyKl5OOqMCnmBkkTQCJ4uLiVElJSaqiouIbV0X1BL1B1D6zTG0GVHl5OdOmTXOWLl1KdXW1ysrKUq7relprL+3IGwA49vPYi9P7BT64bUjLL0b89efTvSf+J43zr2XvqQexSwQ+iikWJMDtwVKshSaroN2kCAIvBes+10y/yEC5gmf+aFNXZbDiQ1CuBZjYMYdT/iOp+tiPdq1fpZCmQ/EYEwQse9cBCa0bFYGowQ57Gdx1qqZmsb/Fr5rnUL9KsGJOkoMuCTHhcI+KmR4jdtdteQbQkF0EyM3buENCUxrRlEYlpvbwXn0ccevliHVVXqUXfOZnVdbdcxviLfjI5wKpQCBgp1KpzDafAFIlJSVOGkn71Pq0Ofg2UlRo18jLUaNGGUuXLu1KXUNp6mo5jmMC8s/Dgjuf20//sp9wx6ndDoRzy5AT9ySmNHPjsLAHhF3xoUMqrhkzzaeIz1/lMu8p+MMHBivnaop3hJwBgpovFY9coKj+1EIIj9++A/13NNFKMf8FByeh2WEvg9Y6Te0yRb9hkmG7WQgEHz3i8vhFfia9SUcrjv+rJKtA8OnzHjsdZFG7zOPfh2vOuFMz/hAT5SjmznQZvb+5SRe+kFDsGoFdwpKAUHhzXoX/Xon84hPWEfzo+lr5n5tXxVZk4tNc1814qWWU+BkETVVXVzu060r7BFH/r279nZqfMWOGnDlzplFcXGzV1NQE8JE1g7BBfH7WxOdtuXdMaL+js9XPcrQ7Qu35Azj7Txg7706rhrlxzcJkZw3BxiqXJbNdEo2SllrY+6cGBcMMUq2ah3+ZxHMlZz1koTzBwhddtNJMPjZjxgSN4rMXHMYfZtFap6hdptlhLyt9Dzxb8+FDKQaM9alrKuHxt71cSk/UHHaZnx59xYcu85/105gHszU7H2YRyjE6bfoayJKK0jBMCksMFOrD1+GOq5EL3mejDlQ+kgjfecmS1k9c11WmaXpCCM9xnBQ+9bTTf5NFRUWp3NxcZ5dddnEff/zxjAqqz6hpXyCqeHzGDLkniweE69aXBE1nqBisBon+bp6R5WXpfDmIbN3fCKgcAC9hNOrVVOo5VvmGgZNfHXFvedfTRaEDdQWsgoICq76+PhQKhULJZDKIT10DaUHLME1TmLjmvaOyDjgkyz4zW6uhaq9D4OzLMcbvTquCjxOahXZPKq0uopOGVFwTiG7Lj1WTaoVAVvc6N6XyKjB8BB0fkgjlot59Ce79G3LhhzQIa8kzscDdv16a+DCtcurIizpAMhwOJxKJhJ2fn283NDS0+ZiyeSoqANYePmJojtk8Te6UGiv6UaCQ2mhSTal11gbWGnVGY/OGVDg7bmdFVxWf/pM14qSyjNNvrxF/WyOqAFh32KjCnGTjUM9wS8QgNdQYoYeKQrdE5OgSkaUHibAqkflegGKgEGRwy7y51yTx5lh17lvmHU1LB/9j8AuL6zIDyLSfdmCR+JQzAAQikUgwHo+H8ClrIF0y1FVkhULGHcPMAw/Jsk/PRg3Xex6COOdyxPipxBR8nITPbIHXd26WmwHNQEMzJSzYISDQjo16fSbc/3fkss/YiFX5bCzw4DmLWt6nfetuQ9BAIJBKpVJ2JBJJxuNxG0gNHz7cSTuZbM4sKh6fMUMepsuPNw+OnW9MSO1jTPQQge6Pa0+gEhLZqlAbBLrOVDou16u4WCeajdVuHatYZVS7K1glzchaLzpgVd3gfdbvePPNdqd6thWi+h55vsTRclFWefCs5L7mQAUh7Yu62wQE2gX3tcD61juDx/V7ufnD9I22BrTW4qSTTpLLly+XNTU1ZnV1dSArKyvY2toaCAaDIdu2Axk1lunrYQxAhEzMe0dl7X9I1D4jCzVc73UonHMFctwUWjV8mIAvUhlnl74FgWa4pSkNCgZboOIt6GfvQTz8T8T61dSI4NyZjfLhC5fGPqEzgnaU6DPbfSpTxo0b51ZWVmZMoj0tmgBYc9DAIflHtj4eOD6+uyzaFk5TAlKgNgrYAN5G0/XKI7MjNzQemH6gVwGDvaWoGSnEuG/q4Jxjpzf9O/qzxClywDfj/eW8YW1cckPWrju/11BN94kVZWVloqysTI4aNcpoaWkx07xrEAgEg8GQ1jqYSqUs2vlXCYjckGneOSJ0wEER+4xsvKFqv6N8oWvHCTQomJOEZU5vvau2JWgkmtEWlIY0/QyB3liDfvw/iCduQzc3eSu1+fZdTaFHr13W9CXtyKkB17KsDC+a8jmiZCo3N9duamrK2Osd2uexRyQtKysTe8++P3ufE9d9HDwtueO2I0DtoGxJ6tHgp9WPRk4Z/c7GxWVlZbqsrExtK0TNIIaBv+gWYC6ekXf68PNi1xpT3PC21g9rLWi9JnRL7vWJi8rKylRZWVlP/IMARGlpqVFRUZExEgTD4XAwkUhkWIEgYFqWZaZ1rwY+wlp3jwxOPzhsnxERDFYHn4g47yrkkFGsdTXvJQXrvG8eUQVgCNjJUpQGIUeCWr0c9eA/kC/ej06lkotd6+UbNjLzvtWJtaZpeoBKC0kePhK6wWAwZdu2A9jZ2dl2S0tLinY+dEu8KPgfsmw6L+dPWX9tuUKY2xpJBapasvH2yH2/ekb9YWZVrBVwpk2b5r2VybqxBdiija4DXZaAlZWVFQIio2c2Pn/br6wTWx8KLdO2AAViWxUNxlC18/Dhw82ysjKptRZa9yj5qIqKChd/e7OBeCKRyJxbEkuXeNrpIhNW4TUlXfuEytgrQ+ZzxitJ68bUq0/UctJE3OsvYEBzLSdmwQ8imqihwQBhiG1bJBiGZueg4vQsxQEhQdbSBXh/PA1x4s64T9/VNDfGPYesDv9w8mfOv+5bnagGXCGEI4Rw0uOJpcfZbNt2+vgLYi0tLQkgOWPGjI7xTptDBDFjxgwBmMYEZ3/ktltHFGglsN8JtM6+MHpB8T9brppZFZPZ2dkhwNywYYO86qqrekURekVRATl8+HCrqqqqzUoUCASCgDUxL5j92A+9S4f93D5CFn99VkADep3Bsr+EfjPmsdid+Dq/3lhMxLRp04zy8vIM5Q8AgXA4HFBKBW3bzrACGYFLktYSDA8SvmdU4PgpZuoUMys7i59eijz519imxQc2fOZK1DYiMkJoRhua3YOQIwR60SeoO69GvvsCCSE3fJi0Hjt7ufdiVcxOmqapXNf1AJW2zbdF7YbD4VQikchQzo5ImZmr3upFJWAUFhaGFp6U/GvR5YlfydC2cUFVtqTxwcCiP/9H/uG/a90V6RCXjKEhnh6Lozd/QAHQC0QFEH5+xcxWGiGtx+wguBhPHBA+8rCLkxdbU9zQlgeZVsRo0AmJXgesBlYJ9CqoXBi5cff3nZuTyWTG0zxFLxx400KfoB0RTSCQlZVltra2ZnSwgUAgYHbgYaVpmobrunLfvEDebcPFj8cYztEM3dHQv7kJY69DWO9pym2o64UPweZgkNTsExT0l+AtWwj/K0O+/TwxzHXv2OYDP1tsv17vkXJdV6f1oApwHcfJSPFtwhGQKioqcoLBoFddXZ0RkrZacZ92BLKAyITcYN6Lx1p/Hzg1cZwoAUo0YgBpiT+juutN1QJVbbDolsBTRz4pb14TsxPpj8wOBoMJ0zTjgUAg0dDQkMT31NoiovbahFpaWupVV1e78Xg85bquoZQybds2LMsyHMcxTnwr8fLPlwa/LPu1eVXuCfZwaWyaAGpA/dFArFHQpBFad+Ldl6f0Sq21gR+mIvfbbz96E1fewZkiBRjjxo1T8XjcraqqMtPXHCCQSqUyqqwAYLmuawLGnFbVsPOn7r8uHBJ67ndUXdD/giMne9OPp/9vbmJG4SA+djTzXLnVxvCQgL0szVhDoDdU4/33SuRLDxHXYv3bduj+05bYrzYl7QwlVEDGccQJBAKpYDDo2rZtR6PRlGmaqYyQNH78eLe8vDyDoP7cdlDpbQUYWVlZxsKmVior5Hsln3nHodOh2KZGF0kYLNAlAuOszeOURmC/H4g9e5Nxw+kfpN5Me2qptMDn2Lbt2LbtpnOP6d5mX9kij5qmUPqoo47yampqnJaWFjuRSCRs204ASSGEDaRc13VvXhFbftp14qLU41aCJtF+ml2XIppAVnrIBo3U2hfJOzjUaxC2bYusrCxRU1PDzJkzt8pjOM3TepWVlU5VVZVTWlpql5SU2KT5uqysrJZwONwCtAYCgZhlWQnAFkKkTNN0b1nnLhtUYV/wZDx0tTPrmQZ+OBn93D3sYcHRQUXWVoRvDzEUPwppdlI26u5r4MTxOC8+3PR2KnjLqIXq9OO+sF+KuW2SeUatlCQdFmIYRqtt2825ubmtsVgslp2dnQTssrKyVHl5eVdhSW+t51P6JEVaW1sJBoNS2bZA+yyKRGO4INcp5FyFfC59gnbzpoog+UQgcfHFwXN/NDueQVJHCGE7jpMIh8MZH4MU4E6bNk1deeWV2wZRMxOQxnwPSBUXFyeBeCQSaRVCxPAn1d69MMu691T3z8E9nTBNepOIquuhaeoh1O99GF4w0j7L6S4L5WlAt7a2dgk46h0IIXQmLY/WWh111FHeWWedZZO2c7e2tsbSIRethmG0Oo7TCsQcx0kIIZJp27h76pLUa4evDPy4qqn1VXn1OXgXH8vAhhpOCmqGGP5JJGwCQREw2lAcEYDg3LfwTp6M+F+Z91lMPbHfMvPU6fNbn9hgu7brQ8qyrIyJMyMEtgCtaeEw3tTUlCgtLbX33HPPFOCmNSFfm5EsKipqq8O2bUxTGuCvRWZN3Ox86g88gabdDkbXC2hkE0UTHO+EL9jH/VHY11DYjuMkU6lUHMjMecac60ybNq3Xztm9tkylnxNCCFlaWtqmcCdte58+IKf/4yfad+Qdlpq0pSPNtS1Z03QdG07/DSIRI6vibXLmvEr2nNcIrV5CgwjOXevy1Dwv+NqZC5sqSTPcX9NPsk1BWlpaKjdu3GhUVVWZubm5VlNTU0dWIBAIBCyttYXv9GIA8p7RkX1nZKcuCRQU5XPV3Yjdf8AcT7NQ9fytDxGKw6SHuuVy5EP/YKM2P7tuo3njLdX28rQtXqUpjgc4aSdmx7btVDQazSR/SA0fPtyrqqrqyBakUyJsG53gjBkzjPFfvtPvMCu5/wBhT88X6gchKUbEd96NlqkH07L7dOLjpoAZoPie6xhUfDkisHnmR8clyx8NPTf5SedPMZ8IJGh3iMkkXmv70L4pW3+bwp20FH3myKL+Nx3U+mjOtOSuW0LSzEDWGH9jw+m/6Xz8uVYEqpeR8+EbZH04i6yKtzFiTSu0MMod05gl+pW8FX3uy7VbbGDzINJ8XMYcK4uKisza2to2rUAwGAymjQZtZlnTNI3p/QIFdw5Slw8w3CnqrD9innUFn2nJ+21+r76wkQ0cj415xY+Rs55Qs1OhO45aoh5tTSa9Ds4iLmnXu2AwmJJSphKJhE1nKd4DVFlZmb7yyiu3elvfFNT+7ujscMUHe1iJ1mnaU/tL1G72iHGB5t0OoGW3A4nvsg9eNLedFwNAU3zfDQySlyLDm7fhaXwhed0LoScmPq8v9gKB1lAolCopKUkdddRRXtexfJNOKW3K9uPjKwsvmNL6TLjUntrbedQxwZrBf2PD6Zds3iPCcwgtmkfOx2+SNbecyIIPkKnkYoV8RwQDb6uc4vdDLyxe8VW8fzrEaUnSCm/AyM3NDaQpbMatMGhZVgCwtNaWCcasnczTdw/YZ6r9j5Hyz/exLJTFW0q0JWc6XCoGXHMu8rl7vccSwT+fVuk7LpummXG5a1Mzkd4G2UZSfA/jFBuOmdA/u756L1M5+2jl7SuUmmSP3CnQsuv+tO66H7Fd9sHN77/Fuoof+geDa36LiPZynZOChncjDx/yafEvKpYvT7IJve43jajyjamD8/YatPHl4I72blv1sccF1bu1I6rPkoI02tvqqAjJ/F+kbCKLKsj65B2in75HZMEHWLGmak/IOZ5pfega0Q9WDB/w6aQHFsTT+2OvupN2eMl4aBmFhYVWXV1dR2TNOL5YpmkGXNeV94yO7vWjbPtyY+zkKDc9Q1XBAN5EMBrY++nbkdf9kpft4A3HLXKec11XdTBz2sFg0LZtO5WVlWWnMxo6w4cPd/v16+dVVFR8HQQVSw47LNBffzbRbG2YarrenkKrPbVhDk+MmSTjk/amZfI+xCbticothB7muB00bz3lYCfg0FN9bV//R/5FydyLEZHed0s7ktaFwYcuSOx+VqyoyJk5c+b2QdSMrvKN6WPz9zaqXgoU2lO3lqBpW7DmqOv9rR/Nrw9LUbMa/v2SgVaaQcPNbiEYmV8dJxblEVxeSdb894ks/IDoZx8SqF6eAj5XWs71LDmPcHjuUmNw5aTXFsS2wNsJgIz/K2kdbDQaDXqeF0omkyHLskL4oTCWaZrGxSXBUX/qZ18fKBleKG55lapBwxi4agnB03ZjWVy9NHZe/K/4ynqni19oprijRo1KLV26NMN/Zpi/3iiiWX/J6ZHwvJfGmUl3V8O1d9FCTzE9NT5VXBKKjd+NxM5TiU3Yg8SYXdDBcOe569KIQKOU4tPZijefguknaG68GLTS3DbLJCfPoPDxWxjy7AWI4NZ9P9oVxNaE7//h6kHnvLx0aapr898EovqUdPrYvL3iVS8FA8mp7YP2/+cJI2lr6l0t4p40vHRPpKFdIZQyhIYAsrD2nOuyN5z+G1K25i9npxg2WqC14qF/GAzZUfO3mQYDhxmgFQjRY5KJzhPtg9HcQGhRBdEvKggvmkf4y3kE1q5yEXqp1ixEys9Twqx08vMWNfUftWTEveXJLgiccdYW6eiCDGUN005dAxnKeuag8JCbBzo3hgaUDNK3vYb489kk5s1Zv/tScfrSuGp1HCeDlMlwOGybppkMBoOpUCjkFhcXuxUVFW1CUk/zr7UWNWccEgk2LBllNtePDTjeOLQ3Xmg1Hs0oZ8BgMzF6Mokxk4mNLSUxrhQvv3+3ynreWzQNdRrX0axdoViyUHHHVQZH/thjr0MF5c/AKRdoBgyzEEJS+MRtDL711wgjvd7ptJga7QmE0FpJqf1jPkU6HL0NFMTj4Qdm1A4+++WlS510OHZmjD32riP0WuGfoaRPTR2ct3dN1SuBZHIKliAZMFevl+L9T23r06diYskTa5J1SddNmzGcjuYMYZomgJg3Xp6fiz4O/EMSFswRHH4ajJnsn08azdFE02eH/u1XLutXw4U3SIaO9iXszEFknafcBzcnn9apB9E69aC2hs1YsxlY9tnYyLLPxoaWVc4IrqgktHIxWZXvuandrGp799Cy5B6h5RpWYhhVyZqXV//nkJK1r8l+G05butSmndpl9Jae67oKsB7c4Kxuda1f362r/x0+bepgGWvm0Vj0hi+aWlosy0oFAoFEKpWKZ2VlJU3TTIXD4VQ0GvWWLl3qVVdXewBzz5mRM3TFnP7ZTnKw5yaGWFoPx1UjhNAjnD2DI/MVJV6/YmmP343W4TuRHDmO+KidSe0wHi8rb7OUsvP8aJo2egTDkpcfcglHJFefq8gtgL8+ImltMtltuuInfzBIxDWzX9I8ebvk1tcUk/eWaMNkTWvw7ekrw9elPFe7CI0HcddVpgkRwzBGhWRwcsjrt1fYKxkX0GNLDG9SluPuhKNlRCdPn5mzTswYNeqsq666ykmzZ9tOPZVxCBFCmK0TIi8acbekJixeetoOvnXRkuZV+FTGxLed4xtV0GnExE0jrmmawnVdUTkpcGHWxVcfv+H0S4i1uJQ/q7jvb/DYQou//tzlwhtMomkP+D+e4jB2V03NasH0EwSvPqq49FaL12e6HHi8gZ1QRLK65DbvYZG68mACjYzHCKxZRmD1MkJrlhNYW0Vg/SqsmmrM2jXIliYl0K1oVesJq0FpZ2NCBBOOYzfFheW1CtNLpWw75mgnNxoZPJGWk+JmYO3HqcCjIa1Ulme7UdMkGDBDUYkZcu2gMq38gOdmK8PoZ3hugRJigEaEdFaOTPUvwek/mNTAYaQGDsMePJJUyShSJSNRkWgndkh0GNemIN7q8UWFpmgw3Hut5tP3NJP31hx3tsk7z2sGDNUEQgInpdFKsLwSFryvqVqs+NMdkj0PFXz8puKTdwQX/8Oi8Lm7kWXnvTXsU/cq8M8MS691p26lcSDDa6dO2aEw68Ise/cd7dT0aNLbN5GbNTN3fuNPM6HZ25SiCiEMwLxJZJ977boWOx6PhwIBnYlbysxbJiZcWZalffNu+wfvuq60LEuIDjjz0E2Cg08SDBvjoTxItEAkK6011/5BCEedKfjPH+HdF6B+AziO5v1XBON31zx9uyC3wOHUiwMIIfBchZPSBMNpZkHItsXsyvWqaDbJ0ZNJ7DiJpq7jBaQdl0ZTQ45RvyHHbKrDaK7HbG5ExpoIxlsJJWNI28ZI2eA5NHgeoAdNQF6sDQmGhQoE8YIhYqEIzZEsvGguKjsPN7cfbl4/vPz+eHkFqEC45w9KdEbOTn3U/lFAIv3m8i88Ru7knzeltea6X3rMfw+OP0fjpARHniEYNEJStx76DRBIQ7OxBvY5XPLmk9Dc4DFwuOBfL5rk95f88eQUJ54n8Vx/PbSUGNoT+BoMnfZJ6IisXb8fBciZq5qanxDihVQq9cSZw7PNXxtyOGCkcaVXbn69QVQhhBDjxo2TlZWVxhULalpDoVA4GAxatm1L2p14XUA5jqM6/gV0IBAQqVRKBgIBQ2ttStFumx4xVnP9r8BOCmSHuHadZnE+mqU5ZbLg7Cvhwzc8otmSxjpNXqGkcYOmoAi+qEi/pTXVyxWvP6apW6/4/S0mc15JMXYXyZKFmqkHprVQaR7Kn9FNcW/gBSN4/SPQf3CPq6C7XOvKM29OatvUPd3lfxlq4zqaeIsip8Cg8mPFuN0MXnvMYfoJBudMS3HX7AD3XKv58/2+SUngJyK+4x3B2hVQOk3w2UeaAUNh6UJN4QCItULtGijor2lu8K1QOQVQs1rz9nMOO04U/PZExT9fMPyPwjCRwgBcJ+3Vldm6tWVZIkOYXNcVHX7jOI4m7cv86Hon8USd/iStu+6o4dgsbBFR08pxEY/HMwpyI5lMZhDUBbxAIKBSqZQifWq0EMJLJpNtiJpKpQRgpFIpEwhKESC4/AtIJTnwhAAba1xGT0pjqdBUlLuMLTUIhgS77Cc46ZeC3ALNJ29DMq5pqNXkF2nqN0jyitpTywshaGmUZOcpHvonnHul5v2XBS/c57F4vuDHv0tx40WSIaPggGM1xUMF1cskA4bCzlOhaJBBKOprhUzTQErSFCut0Bc+WvvIk+H6et6Ou/ONyv8ohH/YmshcVdDSqMjKFSz8QFE0WNB/sOSOq2xKpxnUrhFMOVBz2SmapQvhnjmaP/9Mcec7UPE2TNxD8+WnkvWrNaGIIBnXhKN+G1LA+Yd7XHqrQX5/aNgAhQMFH7ymGbETxJqhuUFTu0aQlQdNGzXFQyTnH6E4+Ifw239Z/Pj36WRuVYvIKX8OVxoS3CTgBgIBL73uGWRsA8dxBCADgYBMpVIiEAgIgGQyaQBWa2urUVJS4o0aNUrSi6QXRllZ2WYfSDuliMbGxozKxgyHwyItTLihUMi2bTsZiURsx3Fsz/Ns13UTQLKgoMBO+0ymcnJy3HTyCDkiN9w4qerTUYNfuGegAHY8eTwDRkfRGgaP0CyvhFETBE11gtVLBcf+1OTF+xXlz8DCjzTTjrZwXX9RcvMF1cthv6P8c0CXfe7h2DD7RcGIsZpEXLJxveLy2wXrVgqOOF3QXC/IKRQkY4J57wjmv6doafSIZMMrD8Orj9r88WTJk/9z2FCt+fcfPFYvddjzEAsnpfjHRSlq1ypKdhDccL7Hh69B6QGaqi81d12tqVuncF3Fvddpln3uMWlvyf+udLnnOsV+Rwn+cJLNbX/SaJKce4Dkvr+7jJ8iuPYXLu+9pOlXrJk/B2a/oCkqMWhp0thxwfl/g9celaxbJQmGoG4dFJcI4q3+x2QnJTuMh6xcX9gsnaaxE5pZTwiOOM3grWc0P/ihwcP/csnrB0IK3n9Z8+gtip//xWD4GMG0YwQ/udRgnyMMjFgLBa8/RsnfL6Lo5stb1y9d+ux/Gqzb58apsSwrkc5ZlXGisQE7Go3almWl0tqOlGVZjuu6rmmaKpVKeaFQyA0EAq7jOG5zc7M3fPhwdeaZZ24RUXtLUTWgiouL3WQymWpqavJIE45gMOiFw2HV0NCgAa+kpEQBVFdXe/X19W0EJicnx2xubgYwL/6ydeHFcPY/R23c/bibLjtlp9v/smfjwSfI+iN/zNjJezN2FwCB8uAHJynAYP4cxZOLAvz7dw51NS5NddBYBwMP0eQW+AujgdZGiZAOUw4UzH4Zxk3xed6/X6D5+9MGn38ME/bUBEOC/GJFVo5m1ASDL+cZhKOCRMzj7CuCSAGHnSZ55i7FhdcLwll+HqrXHnVpqoenbofRk2HVYknpARohJGtWaOprPB66SXPSLyXxFkX5M5Kdd3eZ966mdH945k5/Ta5+UKJVgDP/oPjppRbvvgg//7NEo2htFIybIjjz95pP3vVY8YVk0j6CSXsbPHpzitETNe++AEWDJetWwl6Haua8CmNLPZrqJcVDfIr/yD89fnqZyRWnO4SjARIxBzNgEM0W3PFnuPcDSb8BitGTDIpL/LTz0k6QPftV8l97nOzZL6n6RHJBedJ45bfV1qwlTbFGIJmOy8ogpwfooqIiXVtbK2KxGEVFRToSiYi6ujoZDAZlMpk0bNs2ASGlxDAMp6ioyI1GozrtprhF2CKidlAfeDU1NRLf7CeKioqora1VTU1N3rhx43QaUVV1dTUzZswgbYFoq6a6uhrAiUajbiwWcwF14dL4vEtM87OTBnqDLnjy4cN3ev7Bg43iQQMaDzyepmnHICbuyejJFhr468MmhimYcqCkcCDccqkiGNb84GSTNcsVlXMdxk2xaGnwCIQkE/eAZ+5OUbp/kJ9dJvnn7xTvPK8IRSWRbElro8egqCQRE4SigkQMwlFNIibIyjVAKMZPMXjqdodYq8GAYYDWfPoe/OYmk/de0Sz8QDNhT8E5V5h++h2pmH4C9BsoaW2WHHqKovJj+HQ2HHGG5JAfGVx9lsIKCGLNivz+knnvuvyzXnHMTzU/2xeOP0dw6kXwo8nw9rOCI38sSSUVnmOk1wOskGTAMFi1WFM4UHP3XwX9BrhMnW6x6BPFhmqPfY4wyM4XHDPK48Dj/SyHU6b5BOCahyyfNZCS4hIDs2EDWS++Qu47z5P9weuqJW4v+dwx3ry10Sp/fFVqQxoZXcuyPCll5hSbJJAcN26cqqys1LW1tZSWlrYteEVFhQBoampq86nIz8+XAIZhqNraWre2trbXua56ldcwc3TLtGnTMvFJqdra2kxYrpMOw21zouhgJmsr06ZN08XFxSqNpG2OF67reg+vbl2z+4LkXf0/Vaf868u6X2y477aZg847eM24QwYz7LJTKXj+XiINvi/Kvkea7FRq8NQXBg9+bJCd5wteV5zugta0NPosT26BYNiOAQSK+65XnPQLQUsjxJsF0WxNIm4QjkiScQhHFHZSEwx7JBOKcARStosVBNcRPPIveP8VD4Qg1uKSV2iSXyhorof7b1CcMiXhawkMuP8G7W/ZAzV/Ol3z2mMeg4ZrIlkQCEo816VmjcHNf1DYcUW8WZJTACWjDG5+WTDvXUFjHTz0iSArF5o2Ql4/wZKFikTMa2N+jzxDsnaFwfpVijdqTI443WR9tcu/LoHn7vb59pPPN7nmIbjwBgMNHP1TPyGcdGyy5r3LgNuuYMcz92Knw4c5kbJz53368ss3/3SZOrWowj532oL4Y4+valoPuOmgQsdxnJQQIhWPx9vW+6STTsr836moqHAzJbO+6dgte9y4cXa/fv2S/fr1S9bV1dn4ropeb1RT0Ev1VIaqvvXWW17GkbojHnd5vMeWy8vLVZotyAzCxmcLFL7XkuGC/OPS1s//CJWmad565qB4yY9qn5m646tPTh1j6Ilq8IhwS6nvSBHYZR+cAcPIyoPrHteAnwLnoBmaZELg2JpUCkaMEzzxP8Xbz8Gtrxss/MCjf4kkGYNwVJGIKUJREyEUyYTAjoM0MwYxQSAoub3cP+pSAJYlsROKlkYIhgWnX+Jxxm99amcYgtGTJSf9QrBqqeS0SzSfztYUDjBYVqlxbIWQBsNGC666L0DDBo9d9hecc6XBp7NdqpfB9BMkr89URKKCSDYEI4rsXJNXH3X55cEuR5whWLJQs1OpZNdpKcZMFmTlSk7+tc9+nH25iZR+ImDDgF33C2C0NBD+5GOi898n69PZRD77SMVtp7raoeJ125h77VrmLW624xmVU3oNddo/wctEGwBJKWWGQHX00M+seTdcyDi9V1ZWZkIDBEBZWRlpp+lts/V3bPRr5CjSaddAF5+KJwGCwaCybdtNeycFHMdp82RyXVfcucpdeSesAp4cFA1av6yrHrPvsgcmjXj6vl0GSz1OFZdEYpP2JDZxT2ITppIcNZHBI4JoPw0VY3bx1VC3viaoXaPYYYIkEdMUD4GVX3pk5RkIqQlHYcxkzYVHKobumBmen6o83iq4vcxl7K6a/Y4x2GFng0dvsfnkbcnJ50s+/8gkt5+BFgIpYZd9DUbvalC9XDF8jOTzjyC3n+aFexVrVyhGT5Ys+8wFggRCUP60ovJjlxPOgf9cJpBSc/9HknMO8BgyEkr3N2htVPz1YcH89wVH/tjAdUBKweW3B8ksSEF/PxpcxFsIL5lPeNE8Il/MI1r5Eeaq5V6Lq5ev9/hsjmstfKCeBS/Xehs76EE1vlqpo8+B6ziOGwgE3FQq5YZCoVQymUxZlpUoLi52ampqMjvolvChq9ZOgY+oGUH+W5UkLe2hxLhx48yNGzdaNTU1Fn6UaFApFdBaW6lUykrH4Mt0LFaGv8l4NmGapnRdl9xoyPj1ADly/7CeMDKgdy6SamzQsgbaO4wjPmYyyR0nkNhhZ5Ijx6HyizplQemsPmpXKH30psOInQyKBko+nOUxdbrkubs1i+drRoxTnHBugMY6j/MPd9l5Kvz49yZz3/I44gx/S638WFG7DvY/WjL3TX+9nZTGdTUbqmHuW4rLbrd48ymHY34SwnUVz96lyO+vmLinQTKuCQR9IcnvVsbXu7vuVrY2Eli1hNDKxYRWfEFoeSWhZQux1q7y4sh1Gz2xeFVKLKqwjS/vqFNLlrek4hmLYXoedQcHbm1ZlurgI+umnbjdcDjsJBKJNt/ZzH3A21bp079ViJqpLu3wkUFAMy8vz2xsbMxk5bOCwaCptc7oXA38BBKG4ziZaFFhmm05ydt4bNd1xb7FkdyTc/SO40Ji1FBL7VAg1Iiw1EN0dn4gNXQU9pBR2CUjsQeNwBk4lFTxUJyigehAqIuT8BYGkZ4zvW3nph2Uwmipx6pdh7VhNYH11QTWryKwtorgmhUE1izHaNqoklrUNHty5QZPraxKGVUL3EDVgzXJFUub7SS+yVq7rksHqpmRHVQaMTN/vQzlJI2M0WjUScsTLuANHDjQCwaDqmu0wbYY7rcRUYH2kBDSBgTaQ5tNwAiHw1YikTA6XDNpR9jM89I0TYlvmm2rM+NrkEHmkGkaxxUGBuwb9YaMsNTgAaYqyRGqOMcQxWGhiyTkqJx8nMJi3IIBuHlFuHkFeLkFuNn5eFm5qGgObjQLHYqgQlFUIISyAmAFwDBBSnQHY4BUHsp1Ea6DdGwMO4mwk4hkDDPeioy3IFubMFuaMFoaMZs2YjTWYTbWYtXXYtbXoB3HSyHr40rXxpWsbfT0hlol11Y55rqPUsa6pzck12yMJd00EnbcJDIUU6Wve+k5aYv5zyAnPuV0hRBuMpn0ACc7O9tpaWlxATVw4EB33bp1HYMHVYe/2wy+rYjaVjUg0ryKxE9yIROJhFFTU5NBYCMSiVjxeLwTwgYCASOVSrUhbLoIy7KE1lqmF0imnWDa2so4S3RwnBGjcoKhPfOD/cZKO394SBTkW0ZBvpfKCgXMvGztRaRh5ISVEzQMM9sQBC3lBCTCsrJzCtDaFJ6DUB7tkYkSbUi0YYFSKSfe2oDGSxmW42qSnptqtY2g7Thec1IYiZinG5uR8YaUW19vhluXx1X9/CR1H7Y4zU2tSdWBKoLPR2bmT6eRse03nREKfKT00lYjF99y6AKubdteOBx2pZQZlZOyLMutq6vLeIipadOm6WnTpqk0L7kpgelrw7cdUYE2g0LGJOuL1+1/DcDIy8szGhsb2yguYASDQdO2bSMYDErbtjsirdHhXdHhOrQjq+jQHrRTeIBOSNEB2du6nHFX7Hq9y9BEpq70ttt2rcPzm5pcnWknzUe2eaDRBSEty+pE6RzH0YFAoG17FkJ4gGfbdluuqvQ9Lz8/32toaMg82xZwV1ZWptJxTT2Na5tDbxD1/wEmTDMwxF0JtgAAAABJRU5ErkJggg=='; 





    let content = [];

    generatedSets.forEach((set, index) => {
        if (index > 0) content.push({ text: '', pageBreak: 'before' });

        // --- NEW HEADER BLOCK (As per your latest image) ---

        // 1. Institute Name
        content.push({
            text: 'ST. PAUL INSTITUTE OF PROFESSIONAL STUDIES',
            style: 'headerTitle'
        });

        // 2. Exam Name
        content.push({
            text: paperDetails.examName,
            style: 'examName'
        });

        // 3. Horizontal Line
        content.push({
            canvas: [{ type: 'line', x1: 0, y1: 5, x2: 595 - 2 * 57, y2: 5, lineWidth: 1 }],
            margin: [0, 2, 0, 5] // top, right, bottom, left
        });

        // 4. Details Section (using columns)
        content.push({
            columns: [
                // Left Column
                {
                    width: '*',
                    stack: [
                        { text: [{ text: 'Class: ', bold: true }, paperDetails.className] },
                        { text: [{ text: 'Date: ', bold: true }, paperDetails.examDate] },
                        { text: [{ text: 'Subject: ', bold: true }, paperDetails.subject] }
                    ],
                    style: 'detailsText'
                },
                // Center Column (for SET-A box)
                {
                    width: 'auto',
                    margin: [10, 0, 10, 0],
                    table: {
                        body: [
                            [{ text: `SET-${set.label}`, style: 'setLabel', margin: [10, 2] }]
                        ]
                    }
                },
                // Right Column
                {
                    width: '*',
                    alignment: 'right',
                    stack: [
                        { text: [{ text: 'Year: ', bold: true }, paperDetails.year] },
                        { text: [{ text: 'Max. Marks: ', bold: true }, paperDetails.maxMarks] },
                        { text: [{ text: 'Time: ', bold: true }, paperDetails.timeAllowed] }
                    ],
                    style: 'detailsText'
                }
            ],
            margin: [0, 5, 0, 0] // Add some space above the main content
        });

        // --- Sections and Questions (Unchanged) ---
        const addSection = (title, questions, typePrefix) => {
            if (!questions || questions.length === 0) return;
            const marksPerQ = parseInt(document.getElementById(`${typePrefix}Marks`).value) || 0;
            const numToGenerate = parseInt(document.getElementById(`num${typePrefix.toUpperCase()}`).value) || 0;
            const toAttemptInput = document.getElementById(`${typePrefix}AttemptCount`);
            const toAttempt = toAttemptInput ? (parseInt(toAttemptInput.value) || numToGenerate) : numToGenerate;
            const totalMarks = toAttempt * marksPerQ;
            let noteType = document.getElementById(`${typePrefix}NoteType`).value;
            let note = "All questions are compulsory.";
            if (noteType === 'attempt') note = `Attempt any ${toAttempt} questions.`;
            if (noteType === 'custom') note = document.getElementById(`${typePrefix}CustomNote`).value;
            content.push({ columns: [{ text: title, style: 'sectionTitle', alignment: 'center' }, { text: `(${marksPerQ} × ${toAttempt} = ${totalMarks})`, style: 'marks', alignment: 'right', width: 'auto' }], margin: [0, 20, 0, 5] });
            content.push({ text: note, style: 'sectionDetails' });
            questions.forEach((q, idx) => {
                let questionContent;
                if (q.isOrGroup) {
                    let orParts = [];
                    q.questions.forEach((subQ, i) => {
                        let textContent = [{ text: `${idx + 1}. ` }, subQ.text];
                        if (fileType === 'answerKey' && subQ.answer) { textContent.push({ text: `\n ${subQ.answer}`, bold: true }); }
                        orParts.push({ text: textContent, margin: [0, 0, 0, 5] });
                        if (i < q.questions.length - 1) { orParts.push({ text: 'OR', style: 'orSeparator' }); }
                    });
                    questionContent = orParts;
                } else {
                    let textContent = [{ text: `${idx + 1}. ` }, q.text];
                    if (fileType === 'answerKey' && q.answer) { textContent.push({ text: `\n ${q.answer}`, bold: true }); }
                    questionContent = { text: textContent, margin: [0, 0, 0, 10] };
                }
                content.push(questionContent);
            });
        };
        addSection('Section A (Objective Questions)', set.mcqs, 'mcq');
        addSection('Section A (Very Short Questions)', set.vshorts, 'vshort');
        addSection('Section B (Short Answer Questions)', set.shorts, 'short');
        addSection('Section C (Long Answer Questions)', set.longs, 'long');

        // --- "All the best" message (Unchanged from last time) ---
        content.push({
            stack: [
                { text: '*************************', alignment: 'center', margin: [0, 20, 0, 5] },
                { text: '"All the best"', alignment: 'center', bold: true, fontSize: 14, margin: [0, 0, 0, 5] },
                { text: '*************************', alignment: 'center' }
            ]
        });
    });

    const docDefinition = {
        pageSize: 'A4',
        // MODIFIED: Reset top margin, keep bottom margin for footer
        pageMargins: [57, 57, 57, 85],

        // REMOVED: The repeating header property is no longer needed.

        // REPEATING FOOTER (Unchanged)
        footer: function (currentPage, pageCount) {
            return {
                stack: [
                    { canvas: [{ type: 'line', x1: 0, y1: 5, x2: 595 - 2 * 57, y2: 5, lineWidth: 1 }], margin: [57, 0, 57, 0] },
                    { text: 'SPIPS, 7/1, Boundary Road, Near Laloram Nagar Road, Indore - 452001, Ph: 0731-2499911.', style: 'footerStyle' },
                    { text: 'Email: info@spipsindore.ac.in website: www.spipsindore.com', style: 'footerStyle' }
                ],
            };
        },

        background: { image: watermarkBase64, width: 300, opacity: 0.1, alignment: 'center', absolutePosition: { y: 250 } },
        content: content,
        styles: {
            // MODIFIED Styles for the new header
            headerTitle: { fontSize: 16, bold: true, alignment: 'center', margin: [0, 0, 0, 5] },
            examName: { fontSize: 14, alignment: 'center', margin: [0, 0, 0, 2] },
            detailsText: { fontSize: 11, margin: [0, 2, 0, 2] },
            setLabel: { fontSize: 12, bold: true, alignment: 'center' },

            // Unchanged Styles
            sectionTitle: { fontSize: 14, bold: true },
            marks: { fontSize: 12 },
            sectionDetails: { fontSize: 12, bold: true, margin: [0, 0, 0, 10] },
            orSeparator: { alignment: 'center', bold: true, margin: [0, 5, 0, 5] },
            footerStyle: { alignment: 'center', fontSize: 9, margin: [0, 2, 0, 2] }
        },
        defaultStyle: { fontSize: 12, lineHeight: 1, }
    };

    pdfMake.createPdf(docDefinition).download(`${paperDetails.subject}_${fileType}_${new Date().toISOString().slice(0, 10)}.pdf`);
    showLoading(false);
}

// --- Initial Load ---
window.onload = () => {
    loadTheme();
    addUnit();
};