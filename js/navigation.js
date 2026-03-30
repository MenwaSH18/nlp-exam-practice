// Navigation and slide control
var currentSlide = 0;
var slides = [];
var totalSlides = 0;
var currentFragmentIndex = -1;

// Initialize presentation
async function initPresentation() {
    try {
        // Load all sections and calculate their start slides automatically
        await loadSections();

        // Get all slides after sections are loaded
        slides = document.querySelectorAll('.slide');
        totalSlides = slides.length;

        // Calculate actual startSlide values based on loaded content
        calculateSectionStartSlides();

        // Generate navigation buttons dynamically from config
        generateNavButtons();

        // Update slide numbers dynamically
        updateSlideNumbers();

        // Setup navigation
        setupNavigation();

        // Restore slide position from URL hash (e.g. #slide=42)
        const hashMatch = location.hash.match(/^#slide=(\d+)$/);
        if (hashMatch) {
            const savedSlide = parseInt(hashMatch[1], 10);
            if (savedSlide > 0 && savedSlide < totalSlides) {
                currentSlide = savedSlide;
            }
        }

        // Show the current slide
        slides[currentSlide].classList.add('active');

        // Initialize section nav highlighting
        updateSectionNav();

        console.log(`Presentation loaded: ${totalSlides} slides, starting at slide ${currentSlide}`);
    } catch (error) {
        console.error('Failed to initialize presentation:', error);
    }
}

// Load all section files
async function loadSections() {
    const container = document.getElementById('slide-container');

    for (const section of PRESENTATION_CONFIG.sections) {
        try {
            const response = await fetch(section.file);
            if (!response.ok) {
                throw new Error(`Failed to load ${section.file}`);
            }
            const html = await response.text();

            // Mark section start for later calculation
            const slideCountBefore = container.querySelectorAll('.slide').length;
            container.insertAdjacentHTML('beforeend', html);

            // Store actual start slide (will be used by calculateSectionStartSlides)
            section._actualStartSlide = slideCountBefore;
        } catch (error) {
            console.error(`Error loading section ${section.id}:`, error);
        }
    }
}

// Calculate section start slides based on actual loaded content
// This eliminates the need to manually update startSlide in config.js
function calculateSectionStartSlides() {
    PRESENTATION_CONFIG.sections.forEach((section, index) => {
        if (section._actualStartSlide !== undefined) {
            // Update the startSlide to match actual content
            section.startSlide = section._actualStartSlide;
        }
    });

    // Update totalSlides in config to match reality
    PRESENTATION_CONFIG.totalSlides = totalSlides;

    console.log('Section start slides calculated:',
        PRESENTATION_CONFIG.sections.map(s => `${s.navLabel}: ${s.startSlide}`).join(', '));
}

// Generate navigation buttons dynamically from config
function generateNavButtons() {
    const navButtons = document.getElementById('navButtons');
    if (!navButtons) return;

    // Clear existing buttons
    navButtons.innerHTML = '';

    // Create a nested menu for each section from config
    PRESENTATION_CONFIG.sections.forEach((section, sectionIndex) => {
        const sectionContainer = document.createElement('div');
        sectionContainer.className = 'nav-section';

        // Section header button
        const sectionBtn = document.createElement('button');
        sectionBtn.className = 'nav-section-btn';
        sectionBtn.innerHTML = `<span class="nav-section-num">${sectionIndex + 1}</span><span class="nav-section-label">${section.navLabel}</span><span class="nav-section-arrow">\u203a</span>`;
        sectionBtn.onclick = (e) => {
            e.stopPropagation();
            sectionContainer.classList.toggle('expanded');
        };
        sectionContainer.appendChild(sectionBtn);

        // Slides submenu
        const slidesMenu = document.createElement('div');
        slidesMenu.className = 'nav-slides-menu';

        // Get slides for this section
        const nextSection = PRESENTATION_CONFIG.sections[sectionIndex + 1];
        const sectionStart = section.startSlide;
        const sectionEnd = nextSection ? nextSection.startSlide : totalSlides;

        for (let i = sectionStart; i < sectionEnd; i++) {
            const slide = slides[i];
            if (slide) {
                const h1 = slide.querySelector('h1');
                const title = h1 ? h1.textContent.trim() : `Slide ${i - sectionStart + 1}`;
                const slideNum = i - sectionStart + 1;

                const slideBtn = document.createElement('button');
                slideBtn.className = 'nav-slide-btn';
                slideBtn.innerHTML = `<span class="nav-slide-num">${slideNum}</span>${truncateTitle(title, 25)}`;
                slideBtn.onclick = (e) => {
                    e.stopPropagation();
                    jumpToSection(i);
                };
                slidesMenu.appendChild(slideBtn);
            }
        }

        sectionContainer.appendChild(slidesMenu);
        navButtons.appendChild(sectionContainer);
    });
}

// Truncate title to max length
function truncateTitle(title, maxLength) {
    if (title.length <= maxLength) return title;
    return title.substring(0, maxLength - 1) + '\u2026';
}

// Toggle fullscreen mode
function toggleFullscreen() {
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(err => {
            console.log(`Fullscreen error: ${err.message}`);
        });
    } else {
        document.exitFullscreen();
    }
}

// Setup navigation event listeners
function setupNavigation() {
    // Keyboard navigation
    document.addEventListener('keydown', (e) => {
        const tag = e.target.tagName.toLowerCase();
        if (tag === 'textarea' || tag === 'input' || e.target.isContentEditable) return;
        if (e.key === 'ArrowRight' || e.key === ' ') {
            e.preventDefault();
            nextSlide();
        } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            prevSlide();
        } else if (e.key === 'f' || e.key === 'F') {
            e.preventDefault();
            toggleFullscreen();
        }
    });

    // Touch/swipe support for mobile
    let touchStartX = 0;
    let touchEndX = 0;

    document.addEventListener('touchstart', (e) => {
        touchStartX = e.changedTouches[0].screenX;
    });

    document.addEventListener('touchend', (e) => {
        touchEndX = e.changedTouches[0].screenX;
        handleSwipe();
    });

    function handleSwipe() {
        if (touchEndX < touchStartX - 50) nextSlide();
        if (touchEndX > touchStartX + 50) prevSlide();
    }
}

// Fragment/step helpers
function getFragments(slideEl) {
    var frags = Array.from(slideEl.querySelectorAll('[data-fragment]'));
    frags.sort(function(a, b) {
        return parseInt(a.getAttribute('data-fragment')) - parseInt(b.getAttribute('data-fragment'));
    });
    return frags;
}

function resetFragments(slideEl) {
    slideEl.querySelectorAll('[data-fragment]').forEach(function(el) {
        el.classList.remove('fragment-visible');
    });
    currentFragmentIndex = -1;
}

function showAllFragments(slideEl) {
    var frags = getFragments(slideEl);
    frags.forEach(function(el) {
        el.classList.add('fragment-visible');
    });
    currentFragmentIndex = frags.length - 1;
}

// Show specific slide
function showSlide(n, direction) {
    if (slides.length === 0) return;

    slides[currentSlide].classList.remove('active');
    currentSlide = (n + totalSlides) % totalSlides;
    slides[currentSlide].classList.add('active');

    // Handle fragments based on direction
    if (direction === 'backward') {
        showAllFragments(slides[currentSlide]);
    } else {
        resetFragments(slides[currentSlide]);
    }

    updateButtons();
    updateSectionNav();

    // Persist current slide in URL hash for reload support
    history.replaceState(null, null, `#slide=${currentSlide}`);
}

// Next slide
function nextSlide() {
    var frags = getFragments(slides[currentSlide]);
    if (frags.length > 0 && currentFragmentIndex < frags.length - 1) {
        currentFragmentIndex++;
        frags[currentFragmentIndex].classList.add('fragment-visible');
        // Auto-scroll the answer into view
        setTimeout(function() {
            frags[currentFragmentIndex].scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 50);
        return;
    }
    showSlide(currentSlide + 1, 'forward');
}

// Previous slide
function prevSlide() {
    var frags = getFragments(slides[currentSlide]);
    if (frags.length > 0 && currentFragmentIndex >= 0) {
        frags[currentFragmentIndex].classList.remove('fragment-visible');
        currentFragmentIndex--;
        return;
    }
    showSlide(currentSlide - 1, 'backward');
}

// Jump to specific section
function jumpToSection(slideIndex) {
    showSlide(slideIndex, 'forward');
}

// Open navigation menu (on hover)
function openNav() {
    const navButtons = document.getElementById('navButtons');
    navButtons.classList.remove('collapsed');
}

// Close navigation menu (on mouse leave)
function closeNav() {
    const navButtons = document.getElementById('navButtons');
    navButtons.classList.add('collapsed');
}

// Update button states
function updateButtons() {
    // Optional: disable buttons at start/end
    // Can be implemented if needed
}

// Track previously active section index to detect section changes
let _previousActiveSectionIndex = -1;

// Update section navigation highlighting
function updateSectionNav() {
    // Remove all active states
    document.querySelectorAll('.nav-section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.nav-section-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.nav-slide-btn').forEach(b => b.classList.remove('active'));

    // Determine which section we're in
    const sections = PRESENTATION_CONFIG.sections;
    for (let i = 0; i < sections.length; i++) {
        const currentSection = sections[i];
        const nextSection = sections[i + 1];

        const sectionStart = currentSection.startSlide;
        const sectionEnd = nextSection ? nextSection.startSlide - 1 : PRESENTATION_CONFIG.totalSlides - 1;

        if (currentSlide >= sectionStart && currentSlide <= sectionEnd) {
            const navSections = document.querySelectorAll('.nav-section');
            if (navSections[i]) {
                navSections[i].classList.add('active');
                navSections[i].querySelector('.nav-section-btn')?.classList.add('active');

                // When entering a new section, auto-expand it (keep others as-is)
                if (i !== _previousActiveSectionIndex) {
                    navSections[i].classList.add('expanded');
                    _previousActiveSectionIndex = i;
                }

                // Highlight the current slide within the section
                const slideIndex = currentSlide - sectionStart;
                const slideButtons = navSections[i].querySelectorAll('.nav-slide-btn');
                if (slideButtons[slideIndex]) {
                    slideButtons[slideIndex].classList.add('active');
                }
            }
            break;
        }
    }
}

// Update slide numbers dynamically (restarts at 1 for each section)
function updateSlideNumbers() {
    const sections = PRESENTATION_CONFIG.sections;

    slides.forEach((slide, globalIndex) => {
        const slideNumber = slide.querySelector('.slide-number');
        if (slideNumber) {
            // Find which section this slide belongs to
            let sectionIndex = 0;
            for (let i = 0; i < sections.length; i++) {
                const nextSection = sections[i + 1];
                if (!nextSection || globalIndex < nextSection.startSlide) {
                    sectionIndex = i;
                    break;
                }
            }

            const currentSection = sections[sectionIndex];
            const nextSection = sections[sectionIndex + 1];

            // Calculate slide number within this section
            const sectionStart = currentSection.startSlide;
            const sectionEnd = nextSection ? nextSection.startSlide : totalSlides;
            const sectionTotal = sectionEnd - sectionStart;
            const slideInSection = globalIndex - sectionStart + 1;

            slideNumber.textContent = `${currentSection.navLabel}  \u00b7  ${slideInSection} / ${sectionTotal}`;
        }
    });
}

// Initialize when DOM is loaded
window.addEventListener('DOMContentLoaded', initPresentation);
