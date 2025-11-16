const uploadSection = document.getElementById('uploadSection');
const uploadCard = document.getElementById('uploadCard');
const fileInput = document.getElementById('fileInput');
const fileInfo = document.getElementById('fileInfo');
const transcribeBtn = document.getElementById('transcribeBtn');
const progressSection = document.getElementById('progressSection');
const resultSection = document.getElementById('resultSection');
const errorSection = document.getElementById('errorSection');
const transcriptionText = document.getElementById('transcriptionText');
const copyBtn = document.getElementById('copyBtn');
const downloadBtn = document.getElementById('downloadBtn');
const downloadTxtBtn = document.getElementById('downloadTxtBtn');
const newTranscriptionBtn = document.getElementById('newTranscriptionBtn');
const fileName = document.getElementById('fileName');
const fileSize = document.getElementById('fileSize');
const progressText = document.getElementById('progressText');
const timeElapsed = document.getElementById('timeElapsed');
const progressFill = document.getElementById('progressFill'); // ADDED: Missing reference

let currentFile = null;
let currentTranscription = "";
let startTime = null;
let timerInterval = null; // CHANGED: Renamed to avoid conflict
let progressAnimationInterval = null; // ADDED: Separate interval for progress animation
const API_BASE_URL = 'http://localhost:5000';

// Helper functions to manage visibility of sections
function showSection(section) {
    section.style.display = 'block';
}

function hideSection(section) {
    section.style.display = 'none';
}

// Test backend connection on page load
window.addEventListener('load', async () => {
    try {
        const response = await fetch(`${API_BASE_URL}/health`);
        if (!response.ok) {
            throw new Error('Backend not responding');
        }
        console.log('Backend connection successful');
    } catch (error) {
        console.error('Backend connection failed:', error);
        showError("Unable to connect to the server. Please check your internet connection or try again later. If the issue continues, please reach out to support.");
    }
});

// File type detection function
function detectActualFileType(file) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = function(e) {
            const arr = new Uint8Array(e.target.result);
            let header = '';
            for (let i = 0; i < Math.min(4, arr.length); i++) {
                header += arr[i].toString(16).padStart(2, '0');
            }
            console.log('File header bytes:', header);

            let type = 'unknown';
            if (header.startsWith('52494646') && arr.length > 8) {
                const waveHeader = String.fromCharCode.apply(null, arr.subarray(8, 12));
                if (waveHeader === 'WAVE') {
                    type = 'wav';
                }
            } else if (header.startsWith('494433')) { // ID3
                type = 'mp3';
            } else if (header.startsWith('664c6143')) { // flaC
                type = 'flac';
            } else if (header.startsWith('4f676753')) { // OggS
                type = 'ogg';
            } else if (header.startsWith('000000') && arr.length > 8) {
                const ftypHeader = String.fromCharCode.apply(null, arr.subarray(8, 12));
                if (ftypHeader === 'ftyp') {
                    type = 'm4a';
                }
            } else if (header.startsWith('fff')) { // MP3 without ID3 tag
                type = 'mp3';
            } else if (header.startsWith('1a45dfa3')) { // WEBM (Matroska)
                type = 'webm';
            }

            console.log('Detected file type:', type);
            resolve(type);
        };

        reader.onerror = () => {
            console.log('File reading error, defaulting to unknown');
            resolve('unknown');
        };

        reader.readAsArrayBuffer(file.slice(0, 12));
    });
}

// Event listeners for file upload
uploadCard.addEventListener('click', () => fileInput.click());

uploadCard.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadCard.classList.add('dragover');
});

uploadCard.addEventListener('dragleave', () => {
    uploadCard.classList.remove('dragover');
});

uploadCard.addEventListener('drop', async (e) => {
    e.preventDefault();
    uploadCard.classList.remove('dragover');
    const files = e.dataTransfer.files;
    if (files.length > 0) {
        handleFileSelect(files[0]);
    }
});

fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
        handleFileSelect(e.target.files[0]);
    }
});

async function handleFileSelect(file) {
    const allowedTypes = ['wav', 'mp3', 'm4a', 'ogg', 'flac', 'aac', 'webm'];
    const fileExtension = file.name.split('.').pop().toLowerCase();

    if (!allowedTypes.includes(fileExtension)) {
        showError('Please select a valid audio file (MP3, WAV, M4A, OGG, FLAC, AAC, WEBM)');
        return;
    }

    if (file.size > 100 * 1024 * 1024) {
        showError('File size must be less than 100MB');
        return;
    }

    if (file.size === 0) {
        showError('The selected file appears to be empty. Please choose a valid audio file.');
        return;
    }

    // Show loading state while detecting file type
    transcribeBtn.disabled = true;
    fileInfo.innerHTML = '<div class="loading">Validating file type...</div>';

    try {
        // Detect actual file type using magic numbers
        const actualFileType = await detectActualFileType(file);

        console.log(`File extension: ${fileExtension}, Actual type: ${actualFileType}`);

        // Validate actual file type matches extension
        if (actualFileType === 'unknown') {
            console.warn('Could not determine actual file type, proceeding with extension validation');
        } else if (actualFileType !== fileExtension && actualFileType !== 'mp3' && fileExtension === 'm4a') {
            console.log('M4A file detected with different signature');
        } else if (actualFileType !== fileExtension) {
            showError(`File type mismatch. Extension is .${fileExtension} but file appears to be ${actualFileType.toUpperCase()}. The file may be corrupted or mislabeled.`);
            fileInfo.style.display = 'none';
            return;
        }

        currentFile = file;

        fileName.textContent = file.name;
        fileSize.textContent = formatFileSize(file.size);

        const fileTypeInfo = document.createElement('div');
        fileTypeInfo.className = 'file-type-info';
        fileTypeInfo.textContent = `Type: ${fileExtension.toUpperCase()} ${actualFileType !== 'unknown' ? `(${actualFileType.toUpperCase()})` : ''}`;
        fileTypeInfo.style.fontSize = '0.8em';
        fileTypeInfo.style.color = '#666';

        fileInfo.innerHTML = '';
        fileInfo.appendChild(fileName);
        fileInfo.appendChild(fileSize);
        fileInfo.appendChild(fileTypeInfo);
        showSection(fileInfo);

        transcribeBtn.disabled = false;
        hideError();
        hideResult();

    } catch (error) {
        console.error('Error validating file:', error);
        showError('Error validating file. Please try again or select a different file.');
        hideSection(fileInfo);
    }
}

// Functions to manage file and sections visibility
function clearFile() {
    currentFile = null;
    fileInput.value = '';
    hideSection(fileInfo);
    transcribeBtn.disabled = true;
    hideResult();
}

function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

transcribeBtn.addEventListener('click', async () => {

    if (!currentFile) return;

    const formData = new FormData();
    formData.append('audio_file', currentFile);

    showProgress();
    hideError();
    hideResult();

        uploadSection.style.display='none';
    progressSection.style.display = 'block';
    
    try {
        console.log('Sending request to backend...');
        const response = await fetch(`${API_BASE_URL}/upload`, {
            method: 'POST',
            body: formData
        });

        console.log('Response status:', response.status);

        // if (!response.ok) {
        //     const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        //     throw new Error(errorData.error || `Server error: ${response.status}`);
        // }

         if (!response.ok) {
            const errorText = await response.text();
            let errorMessage = 'Unknown error';
            
            try {
                const errorData = JSON.parse(errorText);
                errorMessage = errorData.error || errorData.detail || errorMessage;
            } catch {
                errorMessage = errorText || `Server error: ${response.status}`;
            }
            
            throw new Error(errorMessage);
        }

        const result = await response.json();
        console.log('Transcription successful');
        
        // Complete the progress bar animation before showing result
        completeProgressAnimation(() => {
            currentTranscription = result.text;
            showResult(result.text);
            hideProgress();
        });
        
   // In your transcribeBtn click handler, add this specific error case:
} catch (error) {
    console.error('Transcription error:', error);
    
    clearProgressAnimations();
    
    let userFriendlyError = 'Transcription failed. ';
    
    if (error.name === 'TypeError' && error.message.includes('fetch')) {
        userFriendlyError += 'Cannot connect to server. Please make sure the Python backend is running.';
    } else if (error.message.includes('Linear') && error.message.includes('in_features')) {
        userFriendlyError += 'Server configuration error. Please try again or restart the backend server.';
    } else if (error.message.includes('tensor') || error.message.includes('reshape')) {
        userFriendlyError += 'The audio file could not be processed. Please try a different file.';
    } else {
        userFriendlyError += error.message;
    }
    
    showError(userFriendlyError);
    hideProgress();
}
});

// Shows the progress section and hides others
function showProgress() {
    console.log('Showing progress section...'); // Debug log
    
    // Hide ALL other sections first
    hideError();
    hideResult();
    uploadSection.style.display = 'none'; // Hide upload section
    
    // Then show progress section
    progressSection.style.display = 'block';
    
    // Reset progress bar
    progressFill.style.width = '0%';
    progressText.textContent = '0%';
    
    // Start timer
    startTime = Date.now();
    updateTimer();
    timerInterval = setInterval(updateTimer, 1000);
    
    // Animate progress bar
    let width = 0;
    progressAnimationInterval = setInterval(() => {
        if (width >= 85) {
            clearInterval(progressAnimationInterval);
        } else {
            width += Math.random() * 10;
            const progressWidth = Math.min(width, 85);
            progressFill.style.width = progressWidth + '%';
            progressText.textContent = Math.round(progressWidth) + '%';
        }
    }, 300);
    
    // Debug: Check current display states
    console.log('Upload section display:', uploadSection.style.display);
    console.log('Progress section display:', progressSection.style.display);
}

// Hides the progress section and reverts back to the upload section
function hideProgress() {
    console.log('Hiding progress section...'); // Debug log
    
    progressSection.style.display = 'none';
    uploadSection.style.display = 'none'; // Show upload section again
    
    // Clear all intervals
    if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
    }
    
    clearProgressAnimations();
    
    // Reset progress bar
    progressFill.style.width = '0%';
    progressText.textContent = '0%';
    startTime = null;
}

// Completes the progress animation (fills the bar to 100%) before showing the result
function completeProgressAnimation(callback) {
    // Clear the existing progress animation
    if (progressAnimationInterval) {
        clearInterval(progressAnimationInterval);
    }
    
    // Animate to 100%
    const currentWidth = parseFloat(progressFill.style.width) || 0;
    let width = currentWidth;
    
    progressAnimationInterval = setInterval(() => {
        if (width >= 100) {
            clearInterval(progressAnimationInterval);
            if (callback) callback();
        } else {
            width += 5; // Faster animation to complete
            const progressWidth = Math.min(width, 100);
            progressFill.style.width = progressWidth + '%';
            progressText.textContent = Math.round(progressWidth) + '%';
        }
    }, 100);
}

// Clears all progress animations
function clearProgressAnimations() {
    if (progressAnimationInterval) {
        clearInterval(progressAnimationInterval);
        progressAnimationInterval = null;
    }
}

// Updates the timer that tracks how long the process has been running
function updateTimer() {
    if (!startTime) return;
    const elapsed = Math.floor((Date.now() - startTime) / 1000);
    timeElapsed.textContent = elapsed + 's';
}

// Function to show the result after the transcription is completed
function showResult(text) {
    transcriptionText.textContent = text;
    resultSection.style.display = 'block'; // Show result section
    progressSection.style.display = 'none'; // Hide progress section
    uploadSection.style.display = 'none'; // Keep upload section hidden
    resultSection.scrollIntoView({ behavior: 'smooth' }); // Scroll to the result section
}

// Function to hide the result section and reset to the initial state
function hideResult() {
    resultSection.style.display = 'none';
    uploadSection.style.display = 'block'; // Show upload section again
}

// Shows error message and hides other sections
function showError(message) {
    errorSection.style.display = 'block';
    document.getElementById('errorMessage').textContent = message;
    uploadSection.style.display = 'block'; // Show upload section on error
    progressSection.style.display = 'none'; // Hide progress section on error
    resultSection.style.display = 'none'; // Hide result section on error
    
    // Auto-hide error after 10 seconds
    setTimeout(() => {
        hideError();
    }, 10000);
}

// Hides the error section
function hideError() {
    errorSection.style.display = 'none';
}
// Copy transcription to clipboard
copyBtn.addEventListener('click', () => {
    if (currentTranscription) {
        navigator.clipboard.writeText(currentTranscription)
            .then(() => {
                copyBtn.textContent = 'Copied!';
                setTimeout(() => {
                    copyBtn.textContent = 'Copy';
                }, 2000);
                console.log('Transcription copied to clipboard');
            })
            .catch(err => {
                console.error('Error copying transcription to clipboard:', err);
            });
    }
});

// Assuming these are the elements
const editBtn = document.getElementById('editBtn');


// Download transcription as .txt file
downloadTxtBtn.addEventListener('click', () => {
    if (currentTranscription) {
        const blob = new Blob([currentTranscription], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'transcription.txt';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }
});
// Start a new transcription
newTranscriptionBtn.addEventListener('click', () => {
    clearFile();
    hideResult();
    hideError();
});
// End of file: templates/app.js
// File: templates/index.html
// --- a/file:///c%3A/Users/fidel/Documents/transcribe-app/templates/index.html
// +++ b/file:///c%3A/Users/f