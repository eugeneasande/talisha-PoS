 /**
         * ASAX CLOUD - IMEI Management Suite Core Execution
         * Confidential and Proprietary
         */
        const { jsPDF } = window.jspdf;
        
        const pdfjsLib = window['pdfjs-dist/build/pdf'] || window.pdfjsLib;
        if (pdfjsLib) {
            pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        }
        
        // Configuration Constants
        const SCRIPT_URL = window.ASAX_CONFIG.SCRIPT_URL; // defined once in scripts/config.js
        const GEMINI_API_KEY = "AIzaSyC1gJTGwOujmZa9fyp_z9R6sJtegqazMBQ"; 

        /** Application State & DOM Bindings */
        const tabs = document.querySelectorAll('.tab-btn');
        const tabContents = document.querySelectorAll('.tab-content');
        let currentAssignMode = 'pdf';
        let currentAddStockMode = 'manual';
        let currentSearchMode = 'single';
        let currentParserMode = 'imei';
        let currentReportMode = 'unsold'; 
        let uploadedFile = null;
        let reportData = {};
        let lastSearchResults = [];
        
        // Reporting State
        const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
        let selectedSheets = [monthNames[new Date().getMonth()]];
        let allUnsoldData = []; 
        let filteredUnsoldData = []; 
        
        // POS Sales State
        let currentSalesMode = 'unsold';
        let salesSelectedSheets = [monthNames[new Date().getMonth()]];
        let salesData = [];

        /** UI Element Selectors */
        const pdfModeBtn = document.getElementById('pdfModeBtn');
        const manualModeBtn = document.getElementById('manualModeBtn');
        const manualStockModeBtn = document.getElementById('manualStockModeBtn');
        const scannerStockModeBtn = document.getElementById('scannerStockModeBtn');
        const pdfInput = document.getElementById('pdfInput');
        const manualInput = document.getElementById('manualInput');
        const manualStockInput = document.getElementById('manualStockInput');
        const scannerInput = document.getElementById('scannerInput');
        
        const dropZone = document.getElementById('dropZone');
        const pdfFile = document.getElementById('pdfFile');
        const fileNameDisplay = document.getElementById('fileName');
        const sheetNameInput = document.getElementById('sheetName');
        const overwriteCheckbox = document.getElementById('overwrite');
        const submitBtn = document.getElementById('submitBtn');
        const assignLoader = document.getElementById('assignLoader');
        const buttonText = document.getElementById('buttonText');
        const resultsDiv = document.getElementById('results');
        const downloadReportBtn = document.getElementById('downloadReportBtn');
        const manualImeisTextarea = document.getElementById('manualImeis');
        const manualNameInput = document.getElementById('manualName');

        const addStockSheetNameInput = document.getElementById('addStockSheetName');
        const addStockHeaderInput = document.getElementById('addStockHeader');
        const addStockImeisTextarea = document.getElementById('addStockImeis');
        const addStockBtn = document.getElementById('addStockBtn');
        const addStockBtnText = document.getElementById('addStockBtnText');
        const addStockLoader = document.getElementById('addStockLoader');
        const addStockResultDiv = document.getElementById('addStockResult');

        const singleSearchModeBtn = document.getElementById('singleSearchModeBtn');
        const bulkSearchModeBtn = document.getElementById('bulkSearchModeBtn');
        const singleSearchInputDiv = document.getElementById('singleSearchInput');
        const bulkSearchInputDiv = document.getElementById('bulkSearchInput');
        const searchImeiInput = document.getElementById('searchImeiInput');
        const searchImeisTextarea = document.getElementById('searchImeisTextarea');
        const searchBtn = document.getElementById('searchBtn');
        const searchBtnText = document.getElementById('searchBtnText');
        const searchLoader = document.getElementById('searchLoader');
        const searchResultList = document.getElementById('searchResultList');
        
        const searchDownloadButtons = document.getElementById('searchDownloadButtons');
        const btnDownloadFull = document.getElementById('btnDownloadFull');
        const btnDownloadFound = document.getElementById('btnDownloadFound');
        const btnDownloadNotFound = document.getElementById('btnDownloadNotFound');

        const rawStockInput = document.getElementById('rawStockInput');
        const parseStockBtn = document.getElementById('parseStockBtn');
        const parsedStockOutput = document.getElementById('parsedStockOutput');
        const copyParsedBtn = document.getElementById('copyParsedBtn');
        const imeiParserModeBtn = document.getElementById('imeiParserModeBtn');
        const assignmentParserModeBtn = document.getElementById('assignmentParserModeBtn');

        const monthSelector = document.getElementById('monthSelector');
        const addMonthBtn = document.getElementById('addMonthBtn');
        const selectedMonthsContainer = document.getElementById('selectedMonthsContainer');
        const reportDateInput = document.getElementById('reportDateInput');
        const reportFilterText = document.getElementById('reportFilterText');
        const generateReportBtn = document.getElementById('generateReportBtn');
        const reportLoader = document.getElementById('reportLoader');
        const reportBtnText = document.getElementById('reportBtnText');
        const reportResultsDiv = document.getElementById('reportResults');
        const downloadReportPdfBtn = document.getElementById('downloadReportPdfBtn');
        const reportCountSpan = document.getElementById('reportCount');
        const reportFilterSection = document.getElementById('reportFilterSection');
        const clearFilterBtn = document.getElementById('clearFilterBtn');

        const unsoldReportModeBtn = document.getElementById('unsoldReportModeBtn');
        const soldReportModeBtn = document.getElementById('soldReportModeBtn');
        
        // Setup Search Clear Buttons Helper
        function setupSearchClear(inputId, btnId) {
            const input = document.getElementById(inputId);
            const btn = document.getElementById(btnId);
            if (!input || !btn) return;
            
            input.addEventListener('input', () => {
                if (input.value.length > 0) btn.classList.remove('hidden');
                else btn.classList.add('hidden');
            });
            
            btn.addEventListener('click', () => {
                input.value = '';
                btn.classList.add('hidden');
                input.focus();
                input.dispatchEvent(new Event('input')); // Trigger any bound search filters
            });
        }
        
        // POS Sales Selectors
        const salesMonthSelector = document.getElementById('salesMonthSelector');
        const salesAddMonthBtn = document.getElementById('salesAddMonthBtn');
        const salesSelectedMonthsContainer = document.getElementById('salesSelectedMonthsContainer');
        const salesViewUnsoldBtn = document.getElementById('salesViewUnsoldBtn');
        const salesViewSoldBtn = document.getElementById('salesViewSoldBtn');
        const salesFetchBtn = document.getElementById('salesFetchBtn');
        const salesFetchBtnText = document.getElementById('salesFetchBtnText');
        const salesLoader = document.getElementById('salesLoader');
        const salesSearchInput = document.getElementById('salesSearchInput');
        const salesTableBody = document.getElementById('salesTableBody');

        /** Tab Navigation Logic */
        tabs.forEach(tab => {
            tab.addEventListener('click', () => {
                tabs.forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                tabContents.forEach(c => c.classList.remove('active'));
                document.getElementById(tab.dataset.tab).classList.add('active');
            });
        });
        
        /** Interface Toggle Handlers */
        function setupToggle(btn1, btn2, div1, div2, callback) {
            btn1.addEventListener('click', () => { btn1.classList.add('active'); btn2.classList.remove('active'); if(div1) div1.classList.remove('hidden'); if(div2) div2.classList.add('hidden'); if(callback) callback('mode1'); });
            btn2.addEventListener('click', () => { btn2.classList.add('active'); btn1.classList.remove('active'); if(div2) div2.classList.remove('hidden'); if(div1) div1.classList.add('hidden'); if(callback) callback('mode2'); });
        }
        
        setupToggle(pdfModeBtn, manualModeBtn, pdfInput, manualInput, (mode) => currentAssignMode = (mode === 'mode1' ? 'pdf' : 'manual'));
        setupToggle(singleSearchModeBtn, bulkSearchModeBtn, singleSearchInputDiv, bulkSearchInputDiv, (mode) => currentSearchMode = (mode === 'mode1' ? 'single' : 'bulk'));
        setupToggle(manualStockModeBtn, scannerStockModeBtn, manualStockInput, scannerInput, (mode) => currentAddStockMode = (mode === 'mode1' ? 'manual' : 'scanner'));

        unsoldReportModeBtn.addEventListener('click', () => {
            unsoldReportModeBtn.classList.add('active');
            soldReportModeBtn.classList.remove('active');
            currentReportMode = 'unsold';
            reportBtnText.textContent = 'Fetch Unsold Data';
            clearReportData();
        });

        soldReportModeBtn.addEventListener('click', () => {
            soldReportModeBtn.classList.add('active');
            unsoldReportModeBtn.classList.remove('active');
            currentReportMode = 'sold';
            reportBtnText.textContent = 'Fetch Sold Data';
            clearReportData();
        });

        function clearReportData() {
            allUnsoldData = [];
            filteredUnsoldData = [];
            reportResultsDiv.innerHTML = '<p class="text-gray-500 text-center mt-10">Data reset. Click Fetch to retrieve.</p>';
            reportCountSpan.classList.add('hidden');
            downloadReportPdfBtn.classList.add('hidden');
        }

        function setParserMode(mode) {
            currentParserMode = mode;
            imeiParserModeBtn.classList.toggle('active', mode === 'imei');
            assignmentParserModeBtn.classList.toggle('active', mode === 'assignment');
            const inputLabel = rawStockInput.parentElement.querySelector('label');
            const outputLabel = parsedStockOutput.parentElement.querySelector('label');
            if (mode === 'imei') {
                inputLabel.textContent = 'Paste Raw Stock Text';
                outputLabel.textContent = 'Formatted IMEI List';
                parsedStockOutput.placeholder = 'Cleaned IMEI list will appear here...';
            } else {
                inputLabel.textContent = 'Paste Search Result Text';
                outputLabel.textContent = 'Formatted Name List';
                parsedStockOutput.placeholder = 'Cleaned Name list will appear here...';
            }
            rawStockInput.value = '';
            parsedStockOutput.value = '';
        }
        imeiParserModeBtn.addEventListener('click', () => setParserMode('imei'));
        assignmentParserModeBtn.addEventListener('click', () => setParserMode('assignment'));

        /** File Drag & Drop Handlers */
        dropZone.addEventListener('click', () => pdfFile.click());
        dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('drop-zone--over'); });
        ['dragleave', 'dragend'].forEach(type => dropZone.addEventListener(type, () => dropZone.classList.remove('drop-zone--over')));
        dropZone.addEventListener('drop', e => {
            e.preventDefault();
            dropZone.classList.remove('drop-zone--over');
            if (e.dataTransfer.files.length && e.dataTransfer.files[0].type === 'application/pdf') {
                handleFile(e.dataTransfer.files[0]);
            }
        });
        pdfFile.addEventListener('change', () => { if (pdfFile.files.length) handleFile(pdfFile.files[0]); });

        function handleFile(file) {
            uploadedFile = file;
            fileNameDisplay.textContent = file.name;
        }

        /** Core Utilities */
        function setLoading(isLoading, loaderElement, textElement, originalText) {
            const btn = loaderElement.parentElement;
            if (isLoading) {
                loaderElement.classList.remove('hidden');
                textElement.textContent = 'Processing...';
                btn.disabled = true;
            } else {
                loaderElement.classList.add('hidden');
                textElement.textContent = originalText;
                btn.disabled = false;
            }
        }

        function toBase64(file) {
            return new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.readAsDataURL(file);
                reader.onload = () => resolve(reader.result.split(',')[1]);
                reader.onerror = error => reject(error);
            });
        }
        
        async function callGoogleScriptDirectly(payload) {
            payload = Object.assign({}, payload, { token: window.ASAX_AUTH.token() });
            const response = await fetch(SCRIPT_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify(payload),
                mode: 'cors',
            });
            if (!response.ok) {
                 const errorText = await response.text();
                 throw new Error(`External Script Execution Error: ${response.statusText} - ${errorText}`);
            }
            if (response.headers.get("Content-Type") && response.headers.get("Content-Type").includes("application/json")) {
                const data = await response.json();
                if (data && data.code === 'AUTH') { window.ASAX_AUTH.expired(); throw new Error(data.message); }
                return data;
            }
            return response.text();
        }

        /** Subsystem: Local PDF Parsing Engine */
        async function extractDataFromPdfLocally(file) {
            const arrayBuffer = await file.arrayBuffer();
            const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
            let extracted = [];
            
            for (let i = 1; i <= pdf.numPages; i++) {
                const page = await pdf.getPage(i);
                const textContent = await page.getTextContent();
                
                let textItems = textContent.items
                    .map(item => item.str.trim())
                    .filter(str => str.length > 0 && str !== 'Assigned Entity' && str !== 'IMEI Asset');
                
                for (let j = 0; j < textItems.length; j++) {
                    const str = textItems[j];
                    
                    const imeiMatch = str.match(/\b\d{15}\b/);
                    if (imeiMatch) {
                        const imei = imeiMatch[0];
                        let name = "Unknown";
                        
                        if (str.replace(imei, '').trim().length > 0) {
                             name = str.replace(imei, '').trim().replace(/^["']|["']$/g, '').trim();
                        } else if (j > 0) {
                             name = textItems[j-1].replace(/^["']|["']$/g, '').trim();
                             if (/^\d{15}$/.test(name) || name.includes("IMEI")) {
                                 name = "Unknown";
                             }
                        }
                        extracted.push({ imei: imei, name: name });
                    }
                }
            }
            return extracted;
        }

        /** Module: Assignment Processing */
        submitBtn.addEventListener('click', handleSubmit);
        downloadReportBtn.addEventListener('click', generatePdfReport);

        async function handleSubmit() {
            setLoading(true, assignLoader, buttonText, 'Process Assignment');
            resultsDiv.innerHTML = '<p class="text-gray-500">Transmitting payload to core system...</p>';
            downloadReportBtn.classList.add('hidden');
            
            const payload = {
                sheetName: sheetNameInput.value,
                overwrite: overwriteCheckbox.checked
            };

            try {
                if (currentAssignMode === 'pdf') {
                    if (!uploadedFile) throw new Error('Source file validation failed. Please provide a valid PDF.');
                    
                    resultsDiv.innerHTML = '<p class="text-gray-500">Extracting assignment matrix from PDF locally...</p>';
                    const extractedData = await extractDataFromPdfLocally(uploadedFile);
                    
                    if (extractedData.length === 0) {
                        throw new Error('Analysis fault. No valid IMEI and Name pairings detected in local document.');
                    }
                    
                    payload.imeis = extractedData;
                    resultsDiv.innerHTML = '<p class="text-gray-500">Local extraction verified. Transmitting parsed payload...</p>';

                } else if (currentAssignMode === 'manual') {
                    const defaultName = manualNameInput.value.trim();
                    const lines = manualImeisTextarea.value.split('\n').map(i => i.trim()).filter(Boolean);
                    
                    let parsedImeis = [];
                    for(let line of lines) {
                        if (line.includes(',')) {
                            const parts = line.split(',');
                            const parsedImei = parts[0].trim();
                            const parsedName = parts[1].trim() || defaultName || 'Unknown';
                            parsedImeis.push({ imei: parsedImei, name: parsedName });
                        } else {
                            if(!defaultName) throw new Error('Data validation error. Target assignee is required for IMEI-only rows.');
                            parsedImeis.push({ imei: line, name: defaultName });
                        }
                    }
                    
                    if (parsedImeis.length === 0) throw new Error('Data validation error. Target assignee and IMEI list are required.');
                    payload.imeis = parsedImeis;
                }

                const result = await callGoogleScriptDirectly(payload);
                displayResults(result.results);

            } catch (error) {
                console.error('System Process Exception:', error);
                resultsDiv.innerHTML = `<p class="text-red-500">System Error: ${error.message}</p>`;
            } finally {
                setLoading(false, assignLoader, buttonText, 'Process Assignment');
            }
        }

        function displayResults(results) {
            if (!results) {
                resultsDiv.innerHTML = '<p class="text-red-500">Data integrity fault: Backend response null.</p>';
                return;
            }
            reportData = {
                assigned: results.filter(r => r.status.includes('assigned') || r.status.includes('overwritten')),
                skipped: results.filter(r => r.status.includes('skipped')),
                not_found: results.filter(r => r.status.includes('not_found')),
                errors: results.filter(r => !r.status.includes('assigned') && !r.status.includes('overwritten') && !r.status.includes('skipped') && !r.status.includes('not_found'))
            };
            
            let html = '<h3 class="font-bold text-lg">Execution Status Report</h3>';
            if (reportData.assigned.length > 0) {
                html += `<div class="p-2 bg-green-100 rounded mt-2"><h4 class="font-semibold text-green-800">✅ Assigned / Overwritten (${reportData.assigned.length})</h4><ul class="list-disc list-inside mt-1 text-green-700">${reportData.assigned.map(item => `<li>${item.imei} → ${item.name}</li>`).join('')}</ul></div>`;
            }
            if (reportData.skipped.length > 0) {
                html += `<div class="p-2 bg-yellow-100 rounded mt-2"><h4 class="font-semibold text-yellow-800">❌ Skipped (${reportData.skipped.length})</h4><ul class="list-disc list-inside mt-1 text-yellow-700">${reportData.skipped.map(item => `<li>${item.imei} (${item.status})</li>`).join('')}</ul></div>`;
            }
            if (reportData.not_found.length > 0) {
                 html += `<div class="p-2 bg-orange-100 rounded mt-2"><h4 class="font-semibold text-orange-800">⚠️ Not Found (${reportData.not_found.length})</h4><ul class="list-disc list-inside mt-1 text-orange-700">${reportData.not_found.map(item => `<li>${item.imei}</li>`).join('')}</ul></div>`;
            }
            if (reportData.errors.length > 0) {
                 html += `<div class="p-2 bg-red-100 rounded mt-2"><h4 class="font-semibold text-red-800">🚨 Errors (${reportData.errors.length})</h4><ul class="list-disc list-inside mt-1 text-red-700">${reportData.errors.map(item => `<li>${item.imei} → ${item.status}</li>`).join('')}</ul></div>`;
            }
            resultsDiv.innerHTML = html;
            if (results && results.length > 0) downloadReportBtn.classList.remove('hidden');
        }
        
        function generatePdfReport() {
            const doc = new jsPDF();
            const now = new Date();
            const refId = 'ASAX-LOG-' + Date.now().toString(36).toUpperCase();
            const pageWidth = doc.internal.pageSize.width;

            doc.setFontSize(9);
            doc.setTextColor(100);
            doc.text("ASAX CLOUD SECURE SYSTEM", pageWidth - 14, 15, { align: 'right' });
            doc.text("Server: cloud.asax.co.ke", pageWidth - 14, 20, { align: 'right' });
            doc.text(`Ref ID: ${refId}`, pageWidth - 14, 25, { align: 'right' });

            doc.setFontSize(18);
            doc.setTextColor(30, 58, 138);
            doc.text("IMEI Assignment Log", 14, 18);
            
            doc.setFontSize(9);
            doc.setTextColor(120);
            doc.setFont("helvetica", "italic");
            doc.text("* This is a system generated report. Official verification via ASAX CLOUD.", 14, 24);
            doc.setFont("helvetica", "normal");
            
            const totalProcessed = reportData.assigned.length + reportData.skipped.length + reportData.not_found.length + reportData.errors.length;
            doc.setFontSize(11);
            doc.setTextColor(50);
            doc.text(`Total Assets Processed: ${totalProcessed}`, 14, 32);

            let startY = 40;
            
            const addTableSection = (title, items, headColor, colHeaders, rowMapping) => {
                if (items.length > 0) {
                    doc.setFontSize(14);
                    doc.setTextColor(0, 0, 0);
                    doc.text(`${title} (${items.length})`, 14, startY);
                    startY += 5;
                    
                    doc.autoTable({
                        head: [colHeaders],
                        body: items.map(rowMapping),
                        startY: startY,
                        theme: 'striped',
                        headStyles: { fillColor: headColor },
                        styles: { fontSize: 9, lineWidth: 0.1, lineColor: [200, 200, 200] }
                    });
                    startY = doc.autoTable.previous.finalY + 15;
                }
            };

            addTableSection("✅ Assigned / Overwritten", reportData.assigned, [34, 197, 94], ['IMEI', 'Assigned Name'], item => [item.imei, item.name]);
            addTableSection("❌ Skipped", reportData.skipped, [234, 179, 8], ['IMEI', 'Status'], item => [item.imei, item.status]);
            addTableSection("⚠️ Not Found", reportData.not_found, [249, 115, 22], ['IMEI'], item => [item.imei]);
            addTableSection("🚨 Errors", reportData.errors, [239, 68, 68], ['IMEI', 'Error Status'], item => [item.imei, item.status]);

            doc.save('imei-assignment-log.pdf');
        }

        /** Module: Stock Management */
        addStockBtn.addEventListener('click', handleAddStock);
        async function handleAddStock() {
            const sheetName = addStockSheetNameInput.value.trim();
            const header = addStockHeaderInput.value.trim();
            
            let extractedImeis = []; // Array of strings (just the IMEI)
            
            if (currentAddStockMode === 'manual') {
                const lines = addStockImeisTextarea.value.split('\n').map(i => i.trim()).filter(Boolean);
                lines.forEach(line => {
                    // Use regex to strictly extract the 15 digit IMEI from any string formatting
                    const match = line.match(/\b\d{15}\b/);
                    if (match) {
                        extractedImeis.push(match[0]);
                    }
                });
            } else if (currentAddStockMode === 'scanner') {
                const items = window.getScannedItems ? window.getScannedItems() : [];
                extractedImeis = items.map(item => item.imei);
            }

            if (!sheetName || !header || extractedImeis.length === 0) { 
                alert('Validation Error: All properties must be satisfied and at least one valid 15-digit IMEI provided.'); 
                return; 
            }
            
            setLoading(true, addStockLoader, addStockBtnText, 'Add Stock');
            addStockResultDiv.innerHTML = '<p class="text-gray-500">Committing records...</p>';
            
            try {
                // Send the flat array of strings to the backend. The backend must be updated to handle this correctly if it currently expects objects.
                const result = await callGoogleScriptDirectly({ action: 'addImeis', sheetName, header, imeis: extractedImeis });
                addStockResultDiv.innerHTML = `<p class="text-green-700 font-semibold">✅ ${result}</p>`;
            } catch (error) {
                addStockResultDiv.innerHTML = `<p class="text-red-500">🚨 Exception: ${error.message}</p>`;
            } finally {
                setLoading(false, addStockLoader, addStockBtnText, 'Add Stock');
            }
        }

        /** Module: Global Lookup Index */
        searchBtn.addEventListener('click', handleSearch);
        btnDownloadFull.addEventListener('click', () => generateSearchPdf('all'));
        btnDownloadFound.addEventListener('click', () => generateSearchPdf('found'));
        btnDownloadNotFound.addEventListener('click', () => generateSearchPdf('not_found'));

        async function handleSearch() {
            lastSearchResults = []; 
            searchDownloadButtons.classList.add('hidden');
            setLoading(true, searchLoader, searchBtnText, 'Search');
            searchResultList.innerHTML = '<p class="text-gray-500">Executing distributed search...</p>';
            try {
                let result;
                if (currentSearchMode === 'single') {
                    const singleImei = searchImeiInput.value.trim();
                    if (!singleImei) { alert('Parameter Missing: IMEI identifier'); setLoading(false, searchLoader, searchBtnText, 'Search'); return; }
                    const url = `${SCRIPT_URL}?imei=${encodeURIComponent(singleImei)}&token=${encodeURIComponent(window.ASAX_AUTH.token())}`;
                    const response = await fetch(url);
                    if (!response.ok) throw new Error(response.statusText);
                    result = await response.json();
                    if (result && result.code === 'AUTH') { window.ASAX_AUTH.expired(); throw new Error(result.message); }
                } else {
                    const imeis = searchImeisTextarea.value.split(/[\n,]/).map(i => i.trim()).filter(i => /^\d{15}$/.test(i));
                    if (imeis.length === 0) { alert('Validation Error: Provide valid formatting.'); setLoading(false, searchLoader, searchBtnText, 'Search'); return; }
                    result = await callGoogleScriptDirectly({ action: 'searchImeis', imeis: imeis });
                }
                if (result.error || !result.results) throw new Error(result.message || 'Invalid external response object');
                lastSearchResults = result.results; 
                let html = '<div class="space-y-3">';
                if (!lastSearchResults.length) html += '<p class="text-gray-500">Index query yielded 0 results.</p>';
                else {
                    lastSearchResults.forEach(item => {
                        html += `<div class="mb-4 border-b pb-2">`;
                        if (item.status === 'found') {
                            html += `<div class="font-bold text-green-700 text-base">✅ ${item.imei} - Record Match (${item.locations.length} cluster(s))</div>`;
                            item.locations.forEach(loc => {
                                html += `<div class="ml-1 text-sm text-gray-700">Allocated Entity: <span class="font-semibold">${loc.name}</span> | Database Segment: <span class="font-semibold">${loc.sheet}</span></div>`;
                            });
                        } else {
                            html += `<div class="font-bold text-yellow-700 text-base">⚠️ ${item.imei} - Unresolved Record</div>`;
                        }
                        html += `</div>`;
                    });
                }
                html += '</div>';
                searchResultList.innerHTML = html;
                if(lastSearchResults.length) searchDownloadButtons.classList.remove('hidden');
            } catch (error) {
                searchResultList.innerHTML = `<p class="text-red-500">Lookup Query Exception: ${error.message}</p>`;
            } finally {
                setLoading(false, searchLoader, searchBtnText, 'Search');
            }
        }

        function generateSearchPdf(type) {
            if (!lastSearchResults || lastSearchResults.length === 0) return;
            const doc = new jsPDF();
            
            const foundItems = lastSearchResults.filter(r => r.status === 'found');
            const notFoundItems = lastSearchResults.filter(r => r.status === 'not_found');
            
            const refId = 'ASAX-AUDIT-' + Date.now().toString(36).toUpperCase();
            const pageWidth = doc.internal.pageSize.width;
            
            doc.setFontSize(9);
            doc.setTextColor(100);
            doc.text("ASAX CLOUD SECURE SYSTEM", pageWidth - 14, 15, { align: 'right' });
            doc.text("Server: cloud.asax.co.ke", pageWidth - 14, 20, { align: 'right' });
            doc.text(`Ref ID: ${refId}`, pageWidth - 14, 25, { align: 'right' });
            
            let titleText = "ASAX Cloud Analytics - Master Ledger Audit";
            if (type === 'found') titleText += " (Valid Records)";
            if (type === 'not_found') titleText += " (Orphaned Records)";

            doc.setFontSize(16);
            doc.setTextColor(30, 58, 138);
            doc.text(titleText, 14, 18);
            
            doc.setFontSize(9);
            doc.setTextColor(120);
            doc.setFont("helvetica", "italic");
            doc.text("* This is a system generated report. Official verification via ASAX CLOUD.", 14, 24);
            doc.setFont("helvetica", "normal");
            
            doc.setFontSize(11);
            doc.setTextColor(50);
            if (type === 'all') {
                doc.text(`Identified Records: ${foundItems.length} | Missing Allocations: ${notFoundItems.length}`, 14, 32);
            } else if (type === 'found') {
                doc.text(`Aggregated Valid Sets: ${foundItems.length}`, 14, 32);
            } else if (type === 'not_found') {
                doc.text(`Aggregated Orphaned Sets: ${notFoundItems.length}`, 14, 32);
            }

            let startY = 40;

            if ((type === 'all' || type === 'found') && foundItems.length > 0) {
                const foundRows = foundItems.flatMap(item => item.locations.map(loc => [item.imei, loc.name, loc.sheet]));
                doc.autoTable({ 
                    head: [['IMEI Asset Identifier', 'Assigned Entity', 'Ledger Segment']], 
                    body: foundRows, 
                    startY, 
                    theme: 'striped', 
                    headStyles: { fillColor: [22, 160, 133] },
                    styles: { lineWidth: 0.1, lineColor: [200, 200, 200] } 
                });
                startY = doc.autoTable.previous.finalY + 10;
            } else if (type === 'found' && foundItems.length === 0) {
                 doc.text("System Query Null.", 14, startY);
            }

            if ((type === 'all' || type === 'not_found') && notFoundItems.length > 0) {
                const notFoundRows = notFoundItems.map(i => [i.imei]);
                doc.autoTable({ 
                    head: [['Unresolved Asset Identifiers']], 
                    body: notFoundRows, 
                    startY, 
                    theme: 'striped', 
                    headStyles: { fillColor: [243, 156, 18] },
                    styles: { lineWidth: 0.1, lineColor: [200, 200, 200] } 
                });
            } else if (type === 'not_found' && notFoundItems.length === 0) {
                doc.text("Index integrity verified. 100% matched.", 14, startY);
            }

            doc.save(`System-Audit-${type}-${new Date().toISOString().slice(0,10)}.pdf`);
        }

        /** Module: String Parsing Utilities */
        parseStockBtn.addEventListener('click', handleParseStock);
        copyParsedBtn.addEventListener('click', handleCopyParsed);
        function handleParseStock() {
            const rawText = rawStockInput.value;
            if (!rawText) return;
            let matches = [];
            if (currentParserMode === 'imei') {
                matches = rawText.match(/\b\d{15}\b/g) || [];
            } else {
                matches = [...rawText.matchAll(/(?:assigned to |allocated entity:\s*)(.*?)(?:\s*in sheet:|\s*\|)/gi)].map(match => match[1].trim()).filter(Boolean);
            }
            parsedStockOutput.value = matches.join('\n');
        }
        function handleCopyParsed() {
            if (!parsedStockOutput.value) return;
            navigator.clipboard.writeText(parsedStockOutput.value).then(() => alert('Data copied to local clipboard'), () => alert('Clipboard execution failed'));
        }

        /** Module: Inventory Reporting Analytics */
        monthNames.forEach(month => {
            const option = document.createElement('option');
            option.value = month;
            option.textContent = month;
            monthSelector.appendChild(option);
            
            // Replicate for Sales POS Tab
            const salesOption = document.createElement('option');
            salesOption.value = month;
            salesOption.textContent = month;
            salesMonthSelector.appendChild(salesOption);
        });

        renderSheetChips();

        function renderSheetChips() {
            selectedMonthsContainer.innerHTML = '';
            selectedSheets.forEach((sheet, index) => {
                const chip = document.createElement('div');
                chip.className = 'chip';
                chip.innerHTML = `${sheet} <button onclick="removeSheet(${index})">×</button>`;
                selectedMonthsContainer.appendChild(chip);
            });
        }

        window.removeSheet = function(index) {
            selectedSheets.splice(index, 1);
            renderSheetChips();
        };

        addMonthBtn.addEventListener('click', () => {
            const val = monthSelector.value;
            if (val && !selectedSheets.includes(val)) {
                selectedSheets.push(val);
                renderSheetChips();
            }
        });

        reportDateInput.addEventListener('change', () => {
            const dateVal = reportDateInput.value;
            if (dateVal) {
                const dateObj = new Date(dateVal);
                const monthShort = dateObj.toLocaleString('en-US', { month: 'short' }); 
                const day = dateObj.getDate(); 
                const newFilter = `${monthShort}.${day}`;
                
                const currentVal = reportFilterText.value.trim();
                if (currentVal) {
                    if (!currentVal.includes(newFilter)) {
                        reportFilterText.value = currentVal + ', ' + newFilter;
                    }
                } else {
                    reportFilterText.value = newFilter;
                }
                applyReportFilter();
            }
        });

        reportFilterText.addEventListener('input', applyReportFilter);
        
        clearFilterBtn.addEventListener('click', () => {
            reportFilterText.value = '';
            applyReportFilter();
        });

        function applyReportFilter() {
            const filterRaw = reportFilterText.value.trim();
            
            if (!filterRaw) {
                filteredUnsoldData = allUnsoldData;
            } else {
                const filterTerms = filterRaw.split(',').map(t => t.trim().toLowerCase()).filter(t => t);
                filteredUnsoldData = allUnsoldData.filter(item => {
                    return filterTerms.some(term => item.batch.toLowerCase().includes(term));
                });
            }
            renderReportTable();
        }

        function renderReportTable() {
            reportCountSpan.textContent = `Asset Count: ${filteredUnsoldData.length}`;
            
            if (filteredUnsoldData.length === 0) {
                reportResultsDiv.innerHTML = '<p class="text-gray-500 text-center mt-10">Data matrix empty for defined parameters.</p>';
            } else {
                let html = '<table class="w-full text-left border-collapse">';
                html += '<thead class="bg-gray-100 sticky top-0"><tr><th class="p-1 sm:p-2 border-b">Asset Number</th><th class="p-1 sm:p-2 border-b">Ledger</th><th class="p-1 sm:p-2 border-b">Batch ID</th><th class="p-1 sm:p-2 border-b">State</th></tr></thead><tbody>';
                filteredUnsoldData.forEach(row => {
                    
                    let statusText = row.assignedTo;
                    let statusColor = 'text-gray-700';

                    if (currentReportMode === 'sold') {
                        statusColor = 'text-red-600 font-semibold';
                        statusText = `Sold (${row.assignedTo})`;
                    } else {
                        if (row.assignedTo && row.assignedTo !== 'Available') {
                            statusColor = 'text-blue-600 font-semibold';
                            statusText = `Allocated: ${row.assignedTo}`;
                        } else {
                            statusColor = 'text-green-600';
                            statusText = 'Standby';
                        }
                    }

                    html += `<tr class="border-b hover:bg-gray-50"><td class="p-1 sm:p-2 font-mono text-[9px] sm:text-xs">${row.imei}</td><td class="p-1 sm:p-2 text-[9px] sm:text-xs font-semibold text-gray-700 truncate max-w-[50px] sm:max-w-none">${row.sheetName}</td><td class="p-1 sm:p-2 text-[9px] sm:text-xs text-gray-600 truncate max-w-[50px] sm:max-w-none">${row.batch}</td><td class="p-1 sm:p-2 ${statusColor} text-[9px] sm:text-xs truncate max-w-[60px] sm:max-w-none" title="${statusText}">${statusText}</td></tr>`;
                });
                html += '</tbody></table>';
                reportResultsDiv.innerHTML = html;
            }
        }

        generateReportBtn.addEventListener('click', async () => {
            if (selectedSheets.length === 0) { alert('Parameter Exception: Ledger properties undefined.'); return; }
            
            const btnTextTarget = currentReportMode === 'sold' ? 'Fetch Sold Data' : 'Fetch Unsold Data';
            setLoading(true, reportLoader, reportBtnText, btnTextTarget);
            
            reportResultsDiv.innerHTML = '<p class="text-gray-500 text-center mt-10">Compiling multi-ledger datasets...</p>';
            downloadReportPdfBtn.classList.add('hidden');
            reportCountSpan.classList.add('hidden');
            reportFilterSection.classList.add('opacity-50', 'pointer-events-none');

            try {
                allUnsoldData = []; 
                
                for (const sheet of selectedSheets) {
                    try {
                        const result = await callGoogleScriptDirectly({ 
                            action: 'generateReport', 
                            sheetName: sheet, 
                            filterText: '',
                            reportType: currentReportMode 
                        });
                        if (result.status !== 'error' && result.results) {
                            const taggedResults = result.results.map(item => ({ ...item, sheetName: sheet }));
                            allUnsoldData = [...allUnsoldData, ...taggedResults];
                        }
                    } catch (innerErr) {
                        console.warn(`Ledger Integration Exception [${sheet}]:`, innerErr);
                    }
                }
                
                filteredUnsoldData = allUnsoldData;
                
                renderReportTable();
                
                reportCountSpan.classList.remove('hidden');
                downloadReportPdfBtn.classList.remove('hidden');
                reportFilterSection.classList.remove('opacity-50', 'pointer-events-none');

            } catch (e) {
                reportResultsDiv.innerHTML = `<p class="text-red-500 p-4">Fatal Extraction Exception: ${e.message}</p>`;
            } finally {
                setLoading(false, reportLoader, reportBtnText, btnTextTarget);
            }
        });

        downloadReportPdfBtn.addEventListener('click', () => {
            if (!filteredUnsoldData.length) return;
            const doc = new jsPDF();
            
            const now = new Date();
            const dateString = now.toLocaleDateString('en-US', { year: 'numeric', month: '2-digit', day: '2-digit' }).replace(/\//g, '');
            const timeString = now.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }).replace(/:/g, '');
            
            const typeStr = currentReportMode === 'sold' ? 'Sold' : 'Unsold';
            const filename = `ASAX_${typeStr}_Export_${dateString}_${timeString}.pdf`;

            const refId = `ASAX-INV-${typeStr.toUpperCase()}-` + Date.now().toString(36).toUpperCase();
            const pageWidth = doc.internal.pageSize.width;

            doc.setFontSize(9);
            doc.setTextColor(100);
            doc.text("ASAX CLOUD SECURE SYSTEM", pageWidth - 14, 15, { align: 'right' });
            doc.text("Server: cloud.asax.co.ke", pageWidth - 14, 20, { align: 'right' });
            doc.text(`Ref ID: ${refId}`, pageWidth - 14, 25, { align: 'right' });

            doc.setFontSize(18);
            doc.setTextColor(30, 58, 138);
            doc.text(`System Analytics - ${typeStr} Assets`, 14, 18);
            
            doc.setFontSize(9);
            doc.setTextColor(120);
            doc.setFont("helvetica", "italic");
            doc.text("* This is a system generated report. Official verification via ASAX CLOUD.", 14, 24);
            doc.setFont("helvetica", "normal");
            
            doc.setFontSize(10);
            doc.setTextColor(80);
            
            doc.text(`Total Assets in Report: ${filteredUnsoldData.length}`, 14, 34);
            doc.text(`Active Ledgers: ${selectedSheets.join(', ')}`, 14, 39);
            
            const filterVal = reportFilterText.value.trim();
            doc.text(`Active Parameters: ${filterVal ? filterVal : 'Global View'}`, 14, 44);
            
            const timestamp = now.toLocaleString('en-US', { 
                weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', 
                hour: '2-digit', minute: '2-digit' 
            });
            doc.text(`Generation Stamp: ${timestamp}`, 14, 49);
            
            doc.setTextColor(0);

            const rows = filteredUnsoldData.map(r => {
                let displayState = r.assignedTo;
                if (currentReportMode === 'unsold') {
                     displayState = r.assignedTo === 'Available' ? 'Standby' : r.assignedTo;
                }
                return [r.imei, r.sheetName, r.batch, displayState];
            });
            
            doc.autoTable({
                head: [['Asset', 'Ledger', 'Batch Allocation', 'Lifecycle Status']],
                body: rows,
                startY: 55,
                theme: 'striped',
                headStyles: { fillColor: currentReportMode === 'sold' ? [220, 38, 38] : [124, 58, 237] }, 
                styles: { fontSize: 8, lineWidth: 0.1, lineColor: [200, 200, 200] }
            });
            
            const pageCount = doc.internal.getNumberOfPages();
            
            for(let i = 1; i <= pageCount; i++) {
                doc.setPage(i);
                doc.setFontSize(8);
                const pageInfo = `Page ${i} of ${pageCount} | Generated: ${timestamp}`;
                
                const pageWidth = doc.internal.pageSize.getWidth();
                const pageX = 14; 
                const pageY = doc.internal.pageSize.height - 10;
                
                doc.text(pageInfo, pageX, pageY);
                
                const creditText = ` | Powered by ASAX CLOUD`;
                doc.text(creditText, pageX + doc.getStringUnitWidth(pageInfo) * doc.getFontSize() / doc.internal.scaleFactor, pageY);
            }

            doc.save(filename);
        });

        // Initialize Base Context
        const curMonth = monthNames[new Date().getMonth()];
        document.getElementById('addStockSheetName').value = curMonth;
        document.getElementById('sheetName').value = curMonth;
        setParserMode('imei');
        
        // Auto-fill stock header with current date
        const today = new Date();
        const shortMonths = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        const formattedDate = `${shortMonths[today.getMonth()]}.${today.getDate()},${today.getFullYear()}()`;
        document.getElementById('addStockHeader').value = formattedDate;

        // Bind Clear buttons
        setupSearchClear('searchImeiInput', 'clearSearchImeiBtn');
        setupSearchClear('searchInput', 'clearScannerSearchBtn');
        setupSearchClear('salesSearchInput', 'clearSalesSearchBtn');
        
        /** MODULE: POS SALES MANAGEMENT */
        
        function renderSalesChips() {
            salesSelectedMonthsContainer.innerHTML = '';
            salesSelectedSheets.forEach((sheet, index) => {
                const chip = document.createElement('div');
                chip.className = 'chip';
                chip.innerHTML = `${sheet} <button onclick="removeSalesSheet(${index})">×</button>`;
                salesSelectedMonthsContainer.appendChild(chip);
            });
        }
        
        window.removeSalesSheet = function(index) {
            salesSelectedSheets.splice(index, 1);
            renderSalesChips();
        };
        
        salesAddMonthBtn.addEventListener('click', () => {
            const val = salesMonthSelector.value;
            if (val && !salesSelectedSheets.includes(val)) {
                salesSelectedSheets.push(val);
                renderSalesChips();
            }
        });
        
        setupToggle(salesViewUnsoldBtn, salesViewSoldBtn, null, null, (mode) => {
            currentSalesMode = mode === 'mode1' ? 'unsold' : 'sold';
            salesFetchBtnText.textContent = currentSalesMode === 'unsold' ? 'Fetch Available Stock' : 'Fetch Sold Stock';
            salesData = [];
            renderSalesTable();
        });
        
        salesFetchBtn.addEventListener('click', async () => {
            if (salesSelectedSheets.length === 0) { alert('Parameter Exception: Select at least one ledger month.'); return; }
            setLoading(true, salesLoader, salesFetchBtnText, currentSalesMode === 'unsold' ? 'Fetch Available Stock' : 'Fetch Sold Stock');
            salesTableBody.innerHTML = '<tr><td colspan="3" class="text-center text-slate-500 py-10"><div class="loader mx-auto mb-3 border-teal-200 border-t-teal-600 w-8 h-8"></div>Retrieving database vectors...</td></tr>';
            
            try {
                salesData = []; 
                for (const sheet of salesSelectedSheets) {
                    try {
                        const result = await callGoogleScriptDirectly({ action: 'generateReport', sheetName: sheet, filterText: '', reportType: currentSalesMode });
                        if (result.status !== 'error' && result.results) {
                            const taggedResults = result.results.map(item => ({ ...item, sheetName: sheet }));
                            salesData = [...salesData, ...taggedResults];
                        }
                    } catch (innerErr) {
                        console.warn(`Ledger Fetch Exception [${sheet}]:`, innerErr);
                    }
                }
                renderSalesTable();
            } catch (e) {
                salesTableBody.innerHTML = `<tr><td colspan="3" class="text-center text-red-500 py-8">Error: ${e.message}</td></tr>`;
            } finally {
                setLoading(false, salesLoader, salesFetchBtnText, currentSalesMode === 'unsold' ? 'Fetch Available Stock' : 'Fetch Sold Stock');
            }
        });

        salesSearchInput.addEventListener('input', renderSalesTable);

        // NEW: Floating Toast Notification System
        function showToast(message, type = 'success') {
            const toast = document.createElement('div');
            toast.className = `fixed bottom-4 right-4 text-white px-4 py-3 rounded shadow-xl z-[100] transition-opacity duration-300 flex items-center text-sm font-semibold ${type === 'success' ? 'bg-green-600' : 'bg-red-600'}`;
            toast.innerHTML = type === 'success' 
                ? `<i class="fas fa-check-circle mr-2 text-lg"></i> ${message}` 
                : `<i class="fas fa-exclamation-triangle mr-2 text-lg"></i> ${message}`;
            document.body.appendChild(toast);
            
            setTimeout(() => {
                toast.classList.add('opacity-0');
                setTimeout(() => toast.remove(), 300);
            }, 3000);
        }

        function renderSalesTable() {
            const rawSearchTerm = salesSearchInput.value.toLowerCase().trim();
            const imeiSearchTerm = rawSearchTerm.replace(/\s+/g, ''); // Strip spaces for robust number matching
            
            let filtered = salesData;
            
            if (rawSearchTerm) {
                // BUG FIX: Convert IMEI to string safely before searching so numbers don't break the filter
                filtered = salesData.filter(item => {
                    const safeImei = String(item.imei).toLowerCase();
                    const safeName = String(item.assignedTo || '').toLowerCase();
                    
                    return safeImei.includes(imeiSearchTerm) || safeName.includes(rawSearchTerm);
                });
            }
            
            if (filtered.length === 0) {
                salesTableBody.innerHTML = `<tr><td colspan="3" class="text-center text-slate-500 py-10">${salesData.length === 0 ? '<i class="fas fa-inbox text-3xl mb-2 opacity-50 block"></i>No data loaded. Click fetch.' : 'No matching assets found.'}</td></tr>`;
                return;
            }
            
            let html = '';
            filtered.forEach(item => {
                const btnColor = currentSalesMode === 'unsold' ? 'bg-teal-600 hover:bg-teal-700' : 'bg-red-500 hover:bg-red-600';
                const btnText = currentSalesMode === 'unsold' ? 'Mark Sold' : 'Cancel Sale';
                const btnIcon = currentSalesMode === 'unsold' ? 'fa-check-circle' : 'fa-undo-alt';
                const targetStatus = currentSalesMode === 'unsold' ? 'sold' : 'available';
                
                html += `
                <tr class="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                    <td class="p-2 sm:p-3 font-mono text-[10px] sm:text-sm text-slate-800 font-semibold tracking-tight break-all max-w-[100px] sm:max-w-none">${item.imei}</td>
                    <td class="p-2 sm:p-3 text-[10px] sm:text-sm">
                        <div class="font-bold text-slate-700 truncate max-w-[100px] sm:max-w-[200px]" title="${item.assignedTo === 'Available' ? 'Standby / Unassigned' : item.assignedTo}">${item.assignedTo === 'Available' ? 'Standby / Unassigned' : item.assignedTo}</div>
                        <div class="text-[8px] sm:text-[10px] text-slate-400 uppercase tracking-wide mt-0.5 truncate max-w-[100px] sm:max-w-[200px]"><i class="fas fa-folder-open mr-1 opacity-70"></i>${item.sheetName} | ${item.batch}</div>
                    </td>
                    <td class="p-2 sm:p-3 text-right">
                        <button class="sales-action-btn ${btnColor} text-white px-2 py-1 sm:px-3 sm:py-1.5 rounded shadow-sm transition-all text-[9px] sm:text-xs font-bold" data-imei="${item.imei}" data-target="${targetStatus}">
                            <i class="fas ${btnIcon} mr-1 hidden sm:inline"></i> ${btnText}
                        </button>
                    </td>
                </tr>`;
            });
            
            salesTableBody.innerHTML = html;
            
            document.querySelectorAll('.sales-action-btn').forEach(btn => {
                btn.addEventListener('click', function() {
                    toggleSaleStatus(this.dataset.imei, this.dataset.target, this);
                });
            });
        }

        async function toggleSaleStatus(imei, targetStatus, btnElement) {
            const originalHTML = btnElement.innerHTML;
            btnElement.disabled = true;
            btnElement.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
            btnElement.classList.add('opacity-75', 'cursor-not-allowed');
            
            try {
                const result = await callGoogleScriptDirectly({ action: 'toggleSoldStatus', imei: imei, targetStatus: targetStatus });
                
                if (result.status === 'success') {
                    // Trigger success notification popup
                    showToast(`Success! IMEI ${imei} ${targetStatus === 'sold' ? 'marked as Sold' : 'reverted to Available'}.`);
                    
                    // Eject the changed item from local pool and refresh the UI safely (Makes it disappear from current view)
                    salesData = salesData.filter(item => String(item.imei) !== String(imei));
                    
                    // Clear the search bar if it was used, or just re-render to hide the ejected item
                    salesSearchInput.value = '';
                    renderSalesTable(); 
                } else {
                    showToast(`Database Sync Failed: ${result.message}`, 'error');
                    btnElement.disabled = false;
                    btnElement.innerHTML = originalHTML;
                    btnElement.classList.remove('opacity-75', 'cursor-not-allowed');
                }
            } catch (err) {
                showToast(`Network Exception: ${err.message}`, 'error');
                btnElement.disabled = false;
                btnElement.innerHTML = originalHTML;
                btnElement.classList.remove('opacity-75', 'cursor-not-allowed');
            }
        }
        
        // Initialize Sales Chips
        renderSalesChips();

        /**
         * ASAX Vision Intelligence Subsystem
         * Integrated Optical Character & AI Registry
         */
        window.__ASAX_INIT = function() {
            let scannedItems = [];
            let html5QrCode = null;
            let cropper = null;
            let currentFile = null;
            let itemToEditId = null;
            let currentDuplicateItem = null;
            
            window.getScannedItems = () => scannedItems;

            const elements = {
                startCameraScanBtn: document.getElementById('startCameraScanBtn'),
                startFileScanBtn: document.getElementById('startFileScanBtn'),
                pasteImageBtn: document.getElementById('pasteImageBtn'),
                manualAddBtn: document.getElementById('manualAddBtn'),
                fileScannerInput: document.getElementById('fileScannerInput'),
                
                scannerModal: document.getElementById('scannerModal'),
                scanModeModal: document.getElementById('scanModeModal'),
                itemDetailsModal: document.getElementById('itemDetailsModal'),
                bulkAssignModal: document.getElementById('bulkAssignModal'),
                duplicateModal: document.getElementById('duplicateModal'),
                
                closeScannerBtn: document.getElementById('closeScannerBtn'),
                modalTitle: document.getElementById('modalTitle'),
                qrReader: document.getElementById('qr-reader'),
                scannerStatus: document.getElementById('scannerStatus'),
                statusContainer: document.getElementById('status-container'),
                cropActions: document.getElementById('crop-actions'),
                scanCroppedBtn: document.getElementById('scanCroppedBtn'),
                
                modeBulkBtn: document.getElementById('modeBulkBtn'),
                modeSingleBtn: document.getElementById('modeSingleBtn'),
                closeModeBtn: document.getElementById('closeModeBtn'),
                
                modalTitleItemDetails: document.getElementById('modalTitleItemDetails'),
                itemImeiInput: document.getElementById('itemImeiInput'),
                itemNameInput: document.getElementById('itemNameInput'),
                saveItemBtn: document.getElementById('saveItemBtn'),
                cancelItemBtn: document.getElementById('cancelItemBtn'),
                
                bulkAssignName: document.getElementById('bulkAssignName'),
                bulkItemsList: document.getElementById('bulkItemsList'),
                saveBulkBtn: document.getElementById('saveBulkBtn'),
                cancelBulkBtn: document.getElementById('cancelBulkBtn'),
                
                dupAssignedName: document.getElementById('dupAssignedName'),
                dupImeiText: document.getElementById('dupImeiText'),
                cancelDupBtn: document.getElementById('cancelDupBtn'),
                modifyDupBtn: document.getElementById('modifyDupBtn'),
                
                itemsTableBody: document.getElementById('itemsTableBody'),
                itemCount: document.getElementById('itemCount'),
                noItemsText: document.getElementById('noItemsText'),
                exportPdfBtn: document.getElementById('exportPdfBtn'),
                clearListBtn: document.getElementById('clearListBtn'),
                sharePdfBtn: document.getElementById('sharePdfBtn'),
                searchInput: document.getElementById('searchInput'),
                zoomInBtn: document.getElementById('zoomInBtn'),
                zoomOutBtn: document.getElementById('zoomOutBtn'),
                transferToAssignBtn: document.getElementById('transferToAssignBtn'),
                
                contrastSlider: document.getElementById('contrastSlider'),
                contrastValue: document.getElementById('contrastValue'),
                imageControls: document.getElementById('imageControls')
            };

            function openModal(modal) {
                modal.classList.remove('hidden');
                setTimeout(() => modal.querySelector('.modal-content')?.classList.replace('scale-95', 'scale-100'), 10);
            }

            function closeModal(modal) {
                modal.querySelector('.modal-content')?.classList.replace('scale-100', 'scale-95');
                setTimeout(() => modal.classList.add('hidden'), 300);
            }

            function renderItems(itemsToRender = scannedItems) {
                elements.itemsTableBody.innerHTML = '';
                
                const totalItemsExist = scannedItems.length > 0;
                const resultsFound = itemsToRender.length > 0;

                if (totalItemsExist && !resultsFound) {
                    elements.noItemsText.textContent = "Data subset not found.";
                    elements.noItemsText.classList.remove('hidden');
                } else if (!totalItemsExist) {
                    elements.noItemsText.textContent = "Memory pool vacant.";
                    elements.noItemsText.classList.remove('hidden');
                } else {
                    elements.noItemsText.classList.add('hidden');
                }

                elements.itemsTableBody.classList.toggle('hidden', !resultsFound);

                itemsToRender.forEach(item => {
                    const row = document.createElement('tr');
                    row.className = 'bg-white border-b hover:bg-slate-50 transition-colors';
                    row.innerHTML = `
                        <td class="px-1 py-1 sm:px-3 sm:py-2 text-[10px] sm:text-sm font-medium text-gray-900 truncate max-w-[80px] sm:max-w-[120px] md:max-w-none" title="${item.name}">${item.name}</td>
                        <td class="px-1 py-1 sm:px-3 sm:py-2 text-[10px] sm:text-sm font-mono font-bold tracking-tight sm:tracking-wide text-teal-700 break-all">${item.imei}</td>
                        <td class="px-1 py-1 sm:px-3 sm:py-2 text-right whitespace-nowrap">
                            <button class="edit-btn text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 p-1 sm:p-1.5 md:p-2 rounded sm:rounded-lg mr-1 transition-colors" data-id="${item.id}" title="Edit Item"><i class="fas fa-edit"></i></button>
                            <button class="delete-btn text-red-600 hover:text-red-800 bg-red-50 hover:bg-red-100 p-1 sm:p-1.5 md:p-2 rounded sm:rounded-lg transition-colors" data-id="${item.id}" title="Delete Item"><i class="fas fa-trash"></i></button>
                        </td>
                    `;
                    elements.itemsTableBody.appendChild(row);
                });

                elements.itemCount.textContent = scannedItems.length;
                updateButtonStates();
            }

            function handleSearch() {
                const searchTerm = elements.searchInput.value.toLowerCase().trim();
                if (!searchTerm) {
                    renderItems(scannedItems);
                    return;
                }
                const filteredItems = scannedItems.filter(item =>
                    item.name.toLowerCase().includes(searchTerm) ||
                    item.imei.toLowerCase().includes(searchTerm)
                );
                renderItems(filteredItems);
            }

            function saveToStorage() {
                localStorage.setItem('scannedImeis', JSON.stringify(scannedItems));
            }

            function loadFromStorage() {
                scannedItems = JSON.parse(localStorage.getItem('scannedImeis') || '[]');
                handleSearch();
            }
            
            function updateButtonStates() {
                const hasItems = scannedItems.length > 0;
                if(elements.transferToAssignBtn) elements.transferToAssignBtn.disabled = !hasItems;
                elements.exportPdfBtn.disabled = !hasItems;
                elements.clearListBtn.disabled = !hasItems;
                const canShareFiles = navigator.share && navigator.canShare && navigator.canShare({ files: [new File([], 'test.pdf', { type: 'application/pdf' })] });
                elements.sharePdfBtn.disabled = !hasItems || !canShareFiles;
            }

            function addItem(imei, name = 'Unnamed') {
                if (scannedItems.some(item => item.imei === imei)) {
                    return false;
                }
                scannedItems.push({ id: Date.now(), name, imei });
                return true;
            }

            function handleItemAction(e) {
                const target = e.target.closest('button');
                if (!target) return;
                const id = Number(target.dataset.id);
                
                if (target.classList.contains('edit-btn')) {
                    const item = scannedItems.find(i => i.id === id);
                    if (item) {
                        itemToEditId = id;
                        elements.modalTitleItemDetails.textContent = "Edit Scanned Item";
                        elements.itemImeiInput.value = item.imei;
                        elements.itemNameInput.value = item.name;
                        openModal(elements.itemDetailsModal);
                    }
                } else if (target.classList.contains('delete-btn')) {
                    if (confirm('Verify destructive operation: Eliminate asset from local registry?')) {
                        scannedItems = scannedItems.filter(i => i.id !== id);
                        saveToStorage();
                        handleSearch();
                    }
                }
            }
            
            elements.contrastSlider.addEventListener('input', (e) => {
                const val = e.target.value;
                elements.contrastValue.textContent = `${val}%`;
                document.documentElement.style.setProperty('--scanner-contrast', `contrast(${val}%)`);
            });

            function resetContrast() {
                elements.contrastSlider.value = 100;
                elements.contrastValue.textContent = `100%`;
                document.documentElement.style.setProperty('--scanner-contrast', `contrast(100%)`);
            }

            function setScannerStatus(htmlContent) {
                elements.statusContainer.innerHTML = htmlContent;
            }

            async function closeAndResetAll() {
                if (html5QrCode && html5QrCode.isScanning) {
                    try {
                        await html5QrCode.stop();
                    } catch (err) {
                        console.error("Hardware Release Exception:", err);
                    }
                }
                if (cropper) {
                    cropper.destroy();
                    cropper = null;
                }
                closeModal(elements.scannerModal);
                elements.cropActions.classList.add('hidden');
                elements.imageControls.classList.add('hidden');
                elements.qrReader.innerHTML = "";
                setScannerStatus('');
                elements.fileScannerInput.value = '';
                html5QrCode = null;
                resetContrast();
            }

            function onScanSuccess(decodedText) {
                const existingItem = scannedItems.find(item => item.imei === decodedText);
                
                if (existingItem) {
                    closeAndResetAll().then(() => {
                        currentDuplicateItem = existingItem;
                        elements.dupAssignedName.textContent = existingItem.name;
                        elements.dupImeiText.textContent = existingItem.imei;
                        openModal(elements.duplicateModal);
                    });
                    return;
                }

                closeAndResetAll().then(() => {
                    itemToEditId = null;
                    elements.modalTitleItemDetails.textContent = "Assign Details to New Code";
                    elements.itemImeiInput.value = decodedText;
                    elements.itemNameInput.value = '';
                    openModal(elements.itemDetailsModal);
                });
            }

            function handleFileSelect(e) {
                currentFile = e.target.files[0];
                if (!currentFile) return;
                openModal(elements.scanModeModal);
            }

            async function handlePasteImage() {
                try {
                    if (!navigator.clipboard || !navigator.clipboard.read) {
                        alert('Browser Compatibility Exception: Clipboard read permissions required.');
                        return;
                    }
                    const clipboardItems = await navigator.clipboard.read();
                    for (const item of clipboardItems) {
                        const imageType = item.types.find(type => type.startsWith('image/'));
                        if (imageType) {
                            const blob = await item.getType(imageType);
                            currentFile = new File([blob], "pasted_image.png", { type: blob.type });
                            openModal(elements.scanModeModal);
                            return; 
                        }
                    }
                    alert('Data fault: Visual payload not detected in system clipboard.');
                } catch (error) {
                    console.error('Buffer read fault:', error);
                    alert(`Clipboard interface exception. Ensure permissions are granted.\nLog: ${error.message}`);
                }
            }

            function startSingleMode() {
                closeModal(elements.scanModeModal);
                const reader = new FileReader();
                reader.onload = (event) => {
                    resetContrast();
                    elements.modalTitle.textContent = "Crop to Scan";
                    elements.imageControls.classList.remove('hidden');
                    
                    elements.qrReader.innerHTML = `<img id="image-to-crop" src="${event.target.result}">`;
                    elements.cropActions.classList.remove('hidden');
                    openModal(elements.scannerModal);
                    
                    setTimeout(() => {
                        cropper = new Cropper(document.getElementById('image-to-crop'), { 
                            aspectRatio: 0, 
                            viewMode: 1, 
                            background: false,
                            autoCropArea: 0.8
                        });
                    }, 100);
                };
                reader.readAsDataURL(currentFile);
            }
            
            async function getImeisFromImageWithGemini(file) {
                const apiKey = GEMINI_API_KEY;
                if (!apiKey) {
                    throw new Error("System configuration error: API Key is missing. Please configure the GEMINI_API_KEY constant in the source code.");
                }

                const fileToBase64 = (file) => {
                    return new Promise((resolve, reject) => {
                        const reader = new FileReader();
                        reader.onloadend = () => resolve(reader.result.split(',')[1]);
                        reader.onerror = reject;
                        reader.readAsDataURL(file);
                    });
                };

                const base64Image = await fileToBase64(file);
                
                const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
                
                const promptText = "Analyze this image containing phone boxes. Extract ONLY the 15-digit numbers labeled explicitly as 'IMEI1' or 'IMEI 1'. Look closely at the barcodes and text. Ignore 'IMEI2', 'S/N', or any other barcodes and numbers. Return the extracted IMEI 1 numbers strictly as a JSON array of strings, like: [\"351416731435445\", \"351416731435767\"]. Return ONLY the JSON array, no markdown formatting or extra text.";

                const payload = {
                    contents: [{
                        parts: [
                            { text: promptText },
                            { inlineData: { mimeType: file.type || "image/jpeg", data: base64Image } }
                        ]
                    }],
                    generationConfig: {
                        temperature: 0.1,
                        responseMimeType: "application/json"
                    }
                };
                
                const response = await fetch(url, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });

                if (!response.ok) {
                    const errorData = await response.json();
                    throw new Error(errorData.error?.message || `Remote Logic Exception: ${response.status}`);
                }
                
                const data = await response.json();
                let textResult = data.candidates?.[0]?.content?.parts?.[0]?.text || "[]";
                
                try {
                    const parsedImeis = JSON.parse(textResult);
                    return parsedImeis.map(imei => ({ imei: String(imei).trim() }));
                } catch (e) {
                    console.error("Neural Output Parse Fault:", textResult);
                    throw new Error("Syntax violation in returned data structural schema.");
                }
            }

            async function startBulkMode() {
                const apiKey = GEMINI_API_KEY;
                if (!apiKey) {
                    alert("System configuration error: Gemini API Key is not set in the source code.");
                    return;
                }

                closeModal(elements.scanModeModal);
                resetContrast();
                elements.imageControls.classList.add('hidden');
                setScannerStatus('<div class="loader"></div><p class="ml-4 font-semibold text-teal-700">AI is analyzing image for IMEI 1s... Please hold.</p>');
                openModal(elements.scannerModal);

                try {
                    const resultData = await getImeisFromImageWithGemini(currentFile);
                    await closeAndResetAll();
                    if (resultData && Array.isArray(resultData) && resultData.length > 0) {
                        const uniqueImeis = [...new Set(resultData.map(item => item.imei))];
                        const uniqueResultData = uniqueImeis.map(imei => ({ imei: imei }));
                        populateBulkAssignModal(uniqueResultData);
                        openModal(elements.bulkAssignModal);
                    } else {
                        alert('Vision process executed seamlessly. Zero valid targets acquired in field.');
                    }
                } catch (error) {
                    console.error('Vision Module Exception:', error);
                    setScannerStatus(`<p class="text-red-500 bg-red-100 p-2 rounded"><strong>Error:</strong> ${error.message}</p>`);
                    setTimeout(closeAndResetAll, 5000);
                }
            }

            async function scanCroppedImage() {
                if (!cropper) return;
                setScannerStatus('<div class="loader"></div><p class="ml-4">Enhancing & Processing cropped area...</p>');
                
                const originalCanvas = cropper.getCroppedCanvas();
                const tempScanner = new Html5Qrcode("qr-reader", { verbose: false });

                const processCanvas = (source, applyContrastSlider, fallbackHighContrast = false) => {
                    const pad = 50; 
                    const canvas = document.createElement('canvas');
                    canvas.width = source.width + (pad * 2);
                    canvas.height = source.height + (pad * 2);
                    const ctx = canvas.getContext('2d');
                    
                    ctx.fillStyle = 'white';
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                    
                    if (fallbackHighContrast) {
                        ctx.filter = 'grayscale(100%) contrast(300%) brightness(1.2)';
                    }
                    
                    ctx.drawImage(source, pad, pad);

                    if (applyContrastSlider && !fallbackHighContrast) {
                        const contrastLevel = parseInt(elements.contrastSlider.value, 10) - 100;
                        if (contrastLevel !== 0) {
                            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                            const data = imageData.data;
                            const factor = (259 * (contrastLevel + 255)) / (255 * (259 - contrastLevel));
                            
                            for (let i = 0; i < data.length; i += 4) {
                                data[i] = factor * (data[i] - 128) + 128;
                                data[i+1] = factor * (data[i+1] - 128) + 128;
                                data[i+2] = factor * (data[i+2] - 128) + 128;
                            }
                            ctx.putImageData(imageData, 0, 0);
                        }
                    }

                    return canvas;
                };

                const attemptScan = (canvas) => {
                    return new Promise((resolve, reject) => {
                        canvas.toBlob((blob) => {
                            const file = new File([blob], "scan.png", { type: "image/png" });
                            tempScanner.scanFile(file, false).then(resolve).catch(reject);
                        }, 'image/png');
                    });
                };

                try {
                    const canvas1 = processCanvas(originalCanvas, true, false);
                    const result1 = await attemptScan(canvas1);
                    onScanSuccess(result1);
                } catch (e1) {
                    try {
                        const canvas2 = processCanvas(originalCanvas, false, true);
                        const result2 = await attemptScan(canvas2);
                        onScanSuccess(result2);
                    } catch (e2) {
                        setScannerStatus(`<p class="text-red-500 font-medium bg-red-50 p-2 rounded">No readable code found in selection. Try adjusting contrast or expanding crop area.</p>`);
                    }
                }
            }

            async function startCameraScanner() {
                if (html5QrCode && html5QrCode.isScanning) {
                    await html5QrCode.stop().catch(err => console.error("Hardware reset failure", err));
                }
                if (cropper) {
                    cropper.destroy();
                    cropper = null;
                }

                resetContrast();
                elements.qrReader.innerHTML = "";
                elements.cropActions.classList.add('hidden');

                html5QrCode = new Html5Qrcode("qr-reader", { verbose: false });
                elements.modalTitle.textContent = "Scan with Camera";
                elements.imageControls.classList.remove('hidden');
                openModal(elements.scannerModal);
                
                setScannerStatus('<p>Negotiating hardware link...</p>');

                const config = { fps: 15, qrbox: { width: 250, height: 100 }, aspectRatio: 1.0 };
                try {
                    await html5QrCode.start({ facingMode: "environment" }, config, onScanSuccess, () => {});
                    setScannerStatus('<p class="text-teal-700 font-medium">Point camera directly at a barcode</p>');
                } catch (err) {
                    setScannerStatus(`<p class="text-red-500">Hardware Feed Exception: ${err.message}</p>`);
                }
            }
            
            function handleSaveItem() {
                const name = elements.itemNameInput.value.trim() || 'Unnamed';
                const imei = elements.itemImeiInput.value.trim();

                if (!imei) {
                    alert("Please enter a valid IMEI code.");
                    return;
                }

                if (itemToEditId) {
                    const duplicateExists = scannedItems.some(i => i.imei === imei && i.id !== itemToEditId);
                    if (duplicateExists) {
                        alert("This IMEI already exists in your list.");
                        return;
                    }
                    const item = scannedItems.find(i => i.id === itemToEditId);
                    if (item) {
                        item.name = name;
                        item.imei = imei;
                    }
                } else {
                    if (!addItem(imei, name)) {
                        alert("This IMEI has already been scanned/added.");
                        return;
                    }
                }
                
                saveToStorage();
                handleSearch(); 
                closeModal(elements.itemDetailsModal);
            }
            
            function populateBulkAssignModal(items) {
                elements.bulkItemsList.innerHTML = '';
                items.forEach(item => {
                    const div = document.createElement('div');
                    div.className = 'flex items-center gap-2 mb-2 bg-white p-2 border rounded shadow-sm';
                    div.innerHTML = `
                        <span class="font-mono text-sm font-bold text-slate-700 flex-shrink-0 w-32 truncate">${item.imei}</span>
                        <input type="text" class="bulk-name-input flex-grow px-3 py-1 border border-gray-300 rounded-md text-sm outline-none focus:border-purple-500" data-imei="${item.imei}" placeholder="Assignee name...">
                    `;
                    elements.bulkItemsList.appendChild(div);
                });
                elements.bulkAssignName.value = '';
            }

            function handleBulkAssignNameChange() {
                document.querySelectorAll('.bulk-name-input').forEach(input => input.value = elements.bulkAssignName.value);
            }

            function handleSaveBulk() {
                let itemsAddedCount = 0;
                document.querySelectorAll('.bulk-name-input').forEach(input => {
                    if (addItem(input.dataset.imei, input.value.trim() || 'Unnamed')) {
                        itemsAddedCount++;
                    }
                });
                if (itemsAddedCount > 0) {
                    saveToStorage();
                    handleSearch(); 
                }
                alert(`Data Transaction Finalized. ${itemsAddedCount} nodes integrated to registry.`);
                closeModal(elements.bulkAssignModal);
            }
            
            function generatePdfBlob() {
                const doc = new jsPDF();
                const today = new Date();
                const dateStr = today.toISOString().split('T')[0];
                const totalImeis = scannedItems.length;

                const refId = 'ASAX-SCAN-' + Date.now().toString(36).toUpperCase();
                const pageWidth = doc.internal.pageSize.width;

                doc.setFontSize(9);
                doc.setTextColor(100);
                doc.text("ASAX CLOUD SECURE SYSTEM", pageWidth - 14, 15, { align: 'right' });
                doc.text("Server: cloud.asax.co.ke", pageWidth - 14, 20, { align: 'right' });
                doc.text(`Ref ID: ${refId}`, pageWidth - 14, 25, { align: 'right' });

                doc.setFontSize(18);
                doc.setTextColor(30, 58, 138);
                doc.text(`Local Memory Asset Ledger`, 14, 18);
                
                doc.setFontSize(9);
                doc.setTextColor(120);
                doc.setFont("helvetica", "italic");
                doc.text(`* System generated registry dump. Date: ${dateStr}`, 14, 24);
                doc.setFont("helvetica", "normal");
                
                doc.setFontSize(11);
                doc.setTextColor(50);
                doc.text(`Total Assets Scanned: ${totalImeis}`, 14, 32);

                doc.autoTable({
                    head: [['Assigned Entity', 'IMEI Asset']],
                    body: scannedItems.map(item => [item.name, item.imei]),
                    startY: 38,
                    theme: 'grid',
                    styles: { font: 'helvetica', fontSize: 10, lineColor: [200, 200, 200], lineWidth: 0.1 },
                    headStyles: { fillColor: [13, 148, 136] } 
                });
                return doc.output('blob');
            }

            function getPdfFilename() {
                const today = new Date();
                const dateStr = today.toISOString().split('T')[0];
                const totalImeis = scannedItems.length;
                return `ASAX-Registry-Dump-${totalImeis}-${dateStr}.pdf`;
            }

            function exportToPdf() {
                const filename = getPdfFilename();
                const url = URL.createObjectURL(generatePdfBlob());
                const a = Object.assign(document.createElement('a'), { href: url, download: filename });
                document.body.appendChild(a);
                a.click();
                URL.revokeObjectURL(url);
                a.remove();
            }
            
            async function sharePdf() {
                const filename = getPdfFilename();
                const pdfFile = new File([generatePdfBlob()], filename, { type: 'application/pdf' });
                if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
                    try {
                        await navigator.share({ title: 'System Registry Export', text: 'Secure export of verified assets.', files: [pdfFile] });
                    } catch (error) {
                        if (error.name !== 'AbortError') alert(`Transmission Failure. Exception: ${error.message}`);
                    }
                } else {
                    alert('System environment lacks native sharing capabilities.');
                }
            }

            function clearList() {
                if (confirm('Acknowledge destructive command. Clear active local memory structure?')) {
                    scannedItems = [];
                    saveToStorage();
                    handleSearch(); 
                }
            }

            /** Bind DOM Observers & Triggers */
            elements.startCameraScanBtn.addEventListener('click', startCameraScanner);
            elements.startFileScanBtn.addEventListener('click', () => elements.fileScannerInput.click());
            elements.pasteImageBtn.addEventListener('click', handlePasteImage);
            
            elements.manualAddBtn.addEventListener('click', () => {
                itemToEditId = null;
                elements.modalTitleItemDetails.textContent = "Type IMEI Manually";
                elements.itemImeiInput.value = '';
                elements.itemNameInput.value = '';
                openModal(elements.itemDetailsModal);
                setTimeout(() => elements.itemImeiInput.focus(), 350);
            });

            elements.fileScannerInput.addEventListener('change', handleFileSelect);
            elements.closeScannerBtn.addEventListener('click', closeAndResetAll);
            elements.scanCroppedBtn.addEventListener('click', scanCroppedImage);
            elements.itemsTableBody.addEventListener('click', handleItemAction);
            elements.modeBulkBtn.addEventListener('click', startBulkMode);
            elements.modeSingleBtn.addEventListener('click', startSingleMode);
            elements.closeModeBtn.addEventListener('click', () => closeModal(elements.scanModeModal));
            
            elements.saveItemBtn.addEventListener('click', handleSaveItem);
            elements.cancelItemBtn.addEventListener('click', () => closeModal(elements.itemDetailsModal));
            
            elements.bulkAssignName.addEventListener('input', handleBulkAssignNameChange);
            elements.saveBulkBtn.addEventListener('click', handleSaveBulk);
            elements.cancelBulkBtn.addEventListener('click', () => closeModal(elements.bulkAssignModal));
            
            elements.cancelDupBtn.addEventListener('click', () => {
                closeModal(elements.duplicateModal);
                currentDuplicateItem = null;
            });
            
            elements.modifyDupBtn.addEventListener('click', () => {
                closeModal(elements.duplicateModal);
                if (currentDuplicateItem) {
                    itemToEditId = currentDuplicateItem.id;
                    elements.modalTitleItemDetails.textContent = "Edit Scanned Item";
                    elements.itemImeiInput.value = currentDuplicateItem.imei;
                    elements.itemNameInput.value = currentDuplicateItem.name;
                    openModal(elements.itemDetailsModal);
                }
            });

            elements.exportPdfBtn.addEventListener('click', exportToPdf);
            elements.clearListBtn.addEventListener('click', clearList);
            elements.sharePdfBtn.addEventListener('click', sharePdf);
            elements.searchInput.addEventListener('input', handleSearch); 
            
            if(elements.transferToAssignBtn) {
                elements.transferToAssignBtn.addEventListener('click', () => {
                    if (scannedItems.length === 0) return;
                    
                    const formattedText = scannedItems.map(item => `${item.imei}, ${item.name}`).join('\n');
                    
                    document.querySelector('[data-tab="assign"]').click();
                    document.getElementById('manualModeBtn').click();
                    
                    const textarea = document.getElementById('manualImeis');
                    textarea.value = formattedText;
                    
                    textarea.focus();
                });
            }
            
            elements.zoomInBtn.addEventListener('click', () => { if(cropper) cropper.zoom(0.1); });
            elements.zoomOutBtn.addEventListener('click', () => { if(cropper) cropper.zoom(-0.1); });

            loadFromStorage();
        };
