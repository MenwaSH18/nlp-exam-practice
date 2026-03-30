// Slide Review Mode - self-contained IIFE
(function () {
    'use strict';

    const STORAGE_KEY = 'slideReviewComments';
    let panelOpen = false;
    let debounceTimer = null;

    // --- DOM Creation ---

    // Toggle button (top-right pencil)
    const toggleBtn = document.createElement('button');
    toggleBtn.className = 'review-toggle-btn';
    toggleBtn.innerHTML = '<span class="review-toggle-icon">&#9998;</span><span class="review-badge" style="display:none;">0</span>';
    toggleBtn.title = 'Toggle Review Mode (R)';
    toggleBtn.addEventListener('click', togglePanel);

    // Panel
    const panel = document.createElement('div');
    panel.className = 'review-panel';
    panel.innerHTML = `
        <div class="review-panel-header">
            <h3>Slide Review</h3>
            <button class="review-close-btn" title="Close (Esc)">&times;</button>
        </div>
        <div class="review-slide-info">
            <div class="review-slide-num"></div>
            <div class="review-slide-title"></div>
            <div class="review-slide-section"></div>
        </div>
        <div class="review-comment-list"></div>
        <textarea class="review-textarea" placeholder="Type your comment for this slide..."></textarea>
        <div class="review-actions">
            <button class="review-export-btn">Export All Comments</button>
            <button class="review-clear-btn">Clear All</button>
        </div>
    `;

    // Export modal (fallback when clipboard unavailable)
    const modal = document.createElement('div');
    modal.className = 'review-modal';
    modal.style.display = 'none';
    modal.innerHTML = `
        <div class="review-modal-content">
            <div class="review-modal-header">
                <h3>Exported Comments</h3>
                <button class="review-modal-close">&times;</button>
            </div>
            <textarea class="review-modal-textarea" readonly></textarea>
            <p class="review-modal-hint">Select all and copy (Ctrl+A, Ctrl+C)</p>
        </div>
    `;

    // --- Initialization ---

    function init() {
        document.body.appendChild(toggleBtn);
        document.body.appendChild(panel);
        document.body.appendChild(modal);

        // Wire up panel buttons
        panel.querySelector('.review-close-btn').addEventListener('click', closePanel);
        panel.querySelector('.review-export-btn').addEventListener('click', exportComments);
        panel.querySelector('.review-clear-btn').addEventListener('click', clearAll);

        // Textarea: save on input (debounced)
        const textarea = panel.querySelector('.review-textarea');
        textarea.addEventListener('input', () => {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(saveCurrentComment, 300);
        });

        // Escape closes panel when focused inside it
        textarea.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                closePanel();
            }
        });

        // Keyboard shortcut: R to toggle
        document.addEventListener('keydown', (e) => {
            const tag = e.target.tagName.toLowerCase();
            if (tag === 'textarea' || tag === 'input' || e.target.isContentEditable) return;
            if (e.key === 'r' || e.key === 'R') {
                if (!e.ctrlKey && !e.metaKey && !e.altKey) {
                    e.preventDefault();
                    togglePanel();
                }
            }
        });

        // Modal close
        modal.querySelector('.review-modal-close').addEventListener('click', () => {
            modal.style.display = 'none';
        });
        modal.addEventListener('click', (e) => {
            if (e.target === modal) modal.style.display = 'none';
        });

        // Hook into slide changes by patching showSlide
        const origShowSlide = window.showSlide;
        if (origShowSlide) {
            window.showSlide = function (n, direction) {
                saveCurrentComment(); // save before navigating away
                origShowSlide(n, direction);
                updatePanel();
            };
        }

        updateBadge();

        // Wait for slides to actually load (initPresentation is async)
        // then do the first panel update
        function waitForSlides() {
            if (document.querySelectorAll('.slide').length > 0) {
                updatePanel();
            } else {
                setTimeout(waitForSlides, 200);
            }
        }
        waitForSlides();
    }

    // --- Comments Storage ---

    function loadComments() {
        try {
            return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
        } catch {
            return {};
        }
    }

    function saveComments(comments) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(comments));
    }

    function saveCurrentComment() {
        const slideIndex = window.currentSlide;
        if (slideIndex === undefined) return;
        const text = panel.querySelector('.review-textarea').value.trim();
        const comments = loadComments();
        if (text) {
            comments[slideIndex] = text;
        } else {
            delete comments[slideIndex];
        }
        saveComments(comments);
        updateBadge();
        updateCommentList();
    }

    // --- Panel Updates ---

    function updatePanel() {
        if (typeof window.currentSlide === 'undefined') return;
        const slideIndex = window.currentSlide;
        const slides = document.querySelectorAll('.slide');
        const slide = slides[slideIndex];
        if (!slide) return;

        // Slide number (global)
        const numEl = panel.querySelector('.review-slide-num');
        numEl.textContent = `Slide ${slideIndex + 1} of ${slides.length}`;

        // Title
        const h1 = slide.querySelector('h1');
        const titleEl = panel.querySelector('.review-slide-title');
        titleEl.textContent = h1 ? h1.textContent.trim() : '(No title)';

        // Section
        const sectionEl = panel.querySelector('.review-slide-section');
        const sectionName = getSectionForSlide(slideIndex);
        sectionEl.textContent = sectionName ? `Section: ${sectionName}` : '';

        // Load comment for this slide
        const comments = loadComments();
        panel.querySelector('.review-textarea').value = comments[slideIndex] || '';

        updateCommentList();
    }

    function updateCommentList() {
        const listEl = panel.querySelector('.review-comment-list');
        const comments = loadComments();
        const keys = Object.keys(comments).map(Number).sort((a, b) => a - b);
        const currentSlideIndex = window.currentSlide;
        const slides = document.querySelectorAll('.slide');

        if (keys.length === 0) {
            listEl.innerHTML = '<div class="review-comment-list-empty">No comments yet</div>';
            return;
        }

        let html = '';
        keys.forEach((slideIndex) => {
            const slide = slides[slideIndex];
            const h1 = slide ? slide.querySelector('h1') : null;
            let title = h1 ? h1.textContent.trim() : '(No title)';
            if (title.length > 30) title = title.substring(0, 30) + '\u2026';

            let preview = comments[slideIndex];
            if (preview.length > 50) preview = preview.substring(0, 50) + '\u2026';

            const isActive = slideIndex === currentSlideIndex ? ' active' : '';

            html += `<div class="review-comment-item${isActive}" data-slide="${slideIndex}">` +
                `<div class="review-comment-item-header">` +
                `<span class="review-comment-item-num">Slide ${slideIndex + 1}</span>` +
                `<span class="review-comment-item-title">${escapeHtml(title)}</span>` +
                `</div>` +
                `<div class="review-comment-item-preview">${escapeHtml(preview)}</div>` +
                `</div>`;
        });

        listEl.innerHTML = html;

        // Wire up click handlers
        listEl.querySelectorAll('.review-comment-item').forEach((item) => {
            item.addEventListener('click', () => {
                const targetSlide = parseInt(item.dataset.slide, 10);
                if (!isNaN(targetSlide) && window.showSlide) {
                    window.showSlide(targetSlide);
                }
            });
        });
    }

    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    function getSectionForSlide(slideIndex) {
        if (typeof PRESENTATION_CONFIG === 'undefined') return '';
        const sections = PRESENTATION_CONFIG.sections;
        for (let i = sections.length - 1; i >= 0; i--) {
            if (slideIndex >= sections[i].startSlide) {
                return sections[i].navLabel;
            }
        }
        return sections[0] ? sections[0].navLabel : '';
    }

    function updateBadge() {
        const comments = loadComments();
        const count = Object.keys(comments).length;
        const badge = toggleBtn.querySelector('.review-badge');
        if (count > 0) {
            badge.textContent = count;
            badge.style.display = '';
        } else {
            badge.style.display = 'none';
        }
    }

    // --- Panel Toggle ---

    function togglePanel() {
        if (panelOpen) closePanel();
        else openPanel();
    }

    function openPanel() {
        panelOpen = true;
        panel.classList.add('open');
        toggleBtn.classList.add('active');
        updatePanel();
        // Focus textarea after transition
        setTimeout(() => panel.querySelector('.review-textarea').focus(), 300);
    }

    function closePanel() {
        saveCurrentComment();
        panelOpen = false;
        panel.classList.remove('open');
        toggleBtn.classList.remove('active');
    }

    // --- Export ---

    function exportComments() {
        const comments = loadComments();
        const keys = Object.keys(comments).map(Number).sort((a, b) => a - b);
        if (keys.length === 0) {
            alert('No comments to export.');
            return;
        }

        const slides = document.querySelectorAll('.slide');
        const sections = typeof PRESENTATION_CONFIG !== 'undefined' ? PRESENTATION_CONFIG.sections : [];
        const title = typeof PRESENTATION_CONFIG !== 'undefined' ? PRESENTATION_CONFIG.title : 'Presentation';

        // Group comments by section
        const grouped = {};
        keys.forEach((slideIndex) => {
            const sectionName = getSectionForSlide(slideIndex);
            if (!grouped[sectionName]) grouped[sectionName] = [];
            const slide = slides[slideIndex];
            const h1 = slide ? slide.querySelector('h1') : null;
            const slideTitle = h1 ? h1.textContent.trim() : '(No title)';
            grouped[sectionName].push({
                slideIndex,
                slideTitle,
                comment: comments[slideIndex]
            });
        });

        // Count unique sections
        const sectionNames = Object.keys(grouped);

        // Format date
        const now = new Date();
        const dateStr = now.toLocaleDateString('en-US', {
            year: 'numeric', month: 'long', day: 'numeric'
        }) + ' at ' + now.toLocaleTimeString('en-US', {
            hour: 'numeric', minute: '2-digit', hour12: true
        });

        // Build markdown
        let md = `# Slide Review Comments\n`;
        md += `Presentation: ${title}\n`;
        md += `Exported: ${dateStr}\n`;
        md += `Total comments: ${keys.length}\n\n---\n`;

        sectionNames.forEach((sectionName) => {
            md += `\n## [Section: ${sectionName}]\n\n`;
            grouped[sectionName].forEach((item) => {
                md += `### Slide ${item.slideIndex + 1}: "${item.slideTitle}"\n`;
                md += `${item.comment}\n\n`;
            });
            md += `---\n`;
        });

        md += `End of review (${keys.length} comment${keys.length !== 1 ? 's' : ''} across ${sectionNames.length} section${sectionNames.length !== 1 ? 's' : ''})\n`;

        // Copy to clipboard
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(md).then(() => {
                showToast('Copied to clipboard!');
            }).catch(() => {
                showModal(md);
            });
        } else {
            showModal(md);
        }
    }

    function showModal(text) {
        const ta = modal.querySelector('.review-modal-textarea');
        ta.value = text;
        modal.style.display = 'flex';
        ta.focus();
        ta.select();
    }

    function showToast(message) {
        const toast = document.createElement('div');
        toast.className = 'review-toast';
        toast.textContent = message;
        document.body.appendChild(toast);
        requestAnimationFrame(() => toast.classList.add('show'));
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => toast.remove(), 300);
        }, 2000);
    }

    // --- Clear All ---

    function clearAll() {
        const comments = loadComments();
        const count = Object.keys(comments).length;
        if (count === 0) {
            alert('No comments to clear.');
            return;
        }
        if (!confirm(`Delete all ${count} comment${count !== 1 ? 's' : ''}? This cannot be undone.`)) return;
        localStorage.removeItem(STORAGE_KEY);
        updatePanel();
        updateBadge();
        showToast('All comments cleared.');
    }

    // --- Start ---

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
