/**
 * CAMPUSDEX EXECUTIVE SLIDE DECK - JAVASCRIPT ENGINE
 * Light Theme Boardroom Presentation Controller
 */

let currentSlide = 1;
const totalSlides = 18;
let notesOpen = false;

document.addEventListener('DOMContentLoaded', () => {
  initThumbnailPips();
  updateSlide();
  setupKeyboard();
  setupTouchSwipe();
});

// Update Slide Display
function updateSlide() {
  const slides = document.querySelectorAll('.slide');
  let activeTopic = '';

  slides.forEach(slide => {
    const slideNum = parseInt(slide.getAttribute('data-slide'), 10);
    if (slideNum === currentSlide) {
      slide.classList.add('active');
      activeTopic = slide.getAttribute('data-topic') || '';
    } else {
      slide.classList.remove('active');
    }
  });

  // Update Header Topic
  const topicEl = document.getElementById('deck-topic');
  if (topicEl) {
    const padNum = currentSlide.toString().padStart(2, '0');
    topicEl.textContent = `Slide ${padNum}: ${activeTopic}`;
  }

  // Update Dropdown Selector
  const selectEl = document.getElementById('slide-jump-select');
  if (selectEl) selectEl.value = currentSlide.toString();

  // Update Bottom Counter
  const counterEl = document.getElementById('deck-counter');
  if (counterEl) {
    const curPad = currentSlide.toString().padStart(2, '0');
    const totPad = totalSlides.toString().padStart(2, '0');
    counterEl.textContent = `${curPad} / ${totPad}`;
  }

  // Update Progress Line
  const progressEl = document.getElementById('deck-progress-bar');
  if (progressEl) {
    const pct = (currentSlide / totalSlides) * 100;
    progressEl.style.width = `${pct}%`;
  }

  // Update Thumbnail Pips
  const pips = document.querySelectorAll('.t-pip');
  pips.forEach((pip, idx) => {
    if (idx + 1 === currentSlide) {
      pip.classList.add('active');
    } else {
      pip.classList.remove('active');
    }
  });

  // Update Speaker Notes if drawer is open
  if (notesOpen) {
    updateSpeakerNotes();
  }
}

function nextSlide() {
  if (currentSlide < totalSlides) {
    currentSlide++;
    updateSlide();
  }
}

function prevSlide() {
  if (currentSlide > 1) {
    currentSlide--;
    updateSlide();
  }
}

function goToSlide(slideNum) {
  if (slideNum >= 1 && slideNum <= totalSlides) {
    currentSlide = slideNum;
    updateSlide();
  }
}

// Generate Bottom Navigation Pips
function initThumbnailPips() {
  const container = document.getElementById('thumbnail-pips');
  if (!container) return;
  container.innerHTML = '';

  for (let i = 1; i <= totalSlides; i++) {
    const pip = document.createElement('div');
    pip.className = `t-pip ${i === 1 ? 'active' : ''}`;
    pip.title = `Slide ${i}`;
    pip.onclick = () => goToSlide(i);
    container.appendChild(pip);
  }
}

// Speaker Notes Drawer Toggle
function toggleSpeakerNotes() {
  notesOpen = !notesOpen;
  const drawer = document.getElementById('speaker-drawer');
  if (drawer) {
    if (notesOpen) {
      drawer.classList.add('open');
      updateSpeakerNotes();
    } else {
      drawer.classList.remove('open');
    }
  }
}

function updateSpeakerNotes() {
  const activeSlide = document.querySelector(`.slide[data-slide="${currentSlide}"]`);
  const contentEl = document.getElementById('drawer-content');
  if (!activeSlide || !contentEl) return;

  const noteEl = activeSlide.querySelector('.speaker-note-text');
  if (noteEl) {
    contentEl.innerHTML = noteEl.innerHTML;
  } else {
    contentEl.innerHTML = '<p>No speaker notes for this slide.</p>';
  }
}

// Fullscreen Presentation Mode
function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => {});
  } else {
    if (document.exitFullscreen) {
      document.exitFullscreen();
    }
  }
}

// Keyboard Shortcuts
function setupKeyboard() {
  document.addEventListener('keydown', (e) => {
    if (['SELECT', 'INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;

    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
      e.preventDefault();
      nextSlide();
    } else if (e.key === 'ArrowLeft' || e.key === 'PageUp' || e.key === 'Backspace') {
      e.preventDefault();
      prevSlide();
    } else if (e.key === 'Home') {
      e.preventDefault();
      goToSlide(1);
    } else if (e.key === 'End') {
      e.preventDefault();
      goToSlide(totalSlides);
    } else if (e.key === 'f' || e.key === 'F') {
      toggleFullscreen();
    } else if (e.key === 'n' || e.key === 'N') {
      toggleSpeakerNotes();
    }
  });
}

// Touchscreen Swipe Support for Tablets / iPads
function setupTouchSwipe() {
  let touchStartX = 0;
  let touchEndX = 0;

  const stage = document.getElementById('deck-stage');
  if (!stage) return;

  stage.addEventListener('touchstart', (e) => {
    touchStartX = e.changedTouches[0].screenX;
  }, { passive: true });

  stage.addEventListener('touchend', (e) => {
    touchEndX = e.changedTouches[0].screenX;
    handleSwipe();
  }, { passive: true });

  function handleSwipe() {
    const diff = touchEndX - touchStartX;
    if (Math.abs(diff) > 50) {
      if (diff < 0) {
        nextSlide();
      } else {
        prevSlide();
      }
    }
  }
}
