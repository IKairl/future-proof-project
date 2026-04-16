// =============================================
// PROMPTGRAMMERS - Visual Effects
// =============================================

const Effects = (() => {
  'use strict';

  // ---- Screen Crack Effect ----
  function showCrack() {
    const overlay = document.getElementById('crackOverlay');
    overlay.classList.remove('hidden');
    overlay.innerHTML = generateCrackSVG();
    document.body.classList.add('shake');
    setTimeout(() => {
      document.body.classList.remove('shake');
    }, 500);
    // Fade out after delay
    setTimeout(() => {
      overlay.style.transition = 'opacity 0.5s ease';
      overlay.style.opacity = '0';
      setTimeout(() => {
        overlay.classList.add('hidden');
        overlay.style.opacity = '1';
        overlay.style.transition = '';
      }, 500);
    }, 800);
  }

  function generateCrackSVG() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const cx = w * (0.3 + Math.random() * 0.4);
    const cy = h * (0.3 + Math.random() * 0.4);

    let paths = '';
    const numCracks = 3 + Math.floor(Math.random() * 4);

    for (let i = 0; i < numCracks; i++) {
      const angle = (Math.PI * 2 * i) / numCracks + (Math.random() - 0.5) * 0.5;
      const length = 50 + Math.random() * 150;
      let d = `M ${cx} ${cy}`;
      let x = cx;
      let y = cy;
      const segments = 3 + Math.floor(Math.random() * 4);
      for (let j = 0; j < segments; j++) {
        const segLen = length / segments;
        const segAngle = angle + (Math.random() - 0.5) * 0.8;
        x += Math.cos(segAngle) * segLen;
        y += Math.sin(segAngle) * segLen;
        d += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
      }
      paths += `<path d="${d}" stroke="white" stroke-width="${1 + Math.random() * 2}" fill="none" opacity="${0.5 + Math.random() * 0.5}"/>`;

      // Branch
      if (Math.random() > 0.4) {
        const branchAngle = angle + (Math.random() > 0.5 ? 1 : -1) * (0.3 + Math.random() * 0.6);
        const bx = x;
        const by = y;
        const bLen = 20 + Math.random() * 60;
        let bd = `M ${bx.toFixed(1)} ${by.toFixed(1)}`;
        const bSegments = 2 + Math.floor(Math.random() * 2);
        let bxx = bx;
        let byy = by;
        for (let k = 0; k < bSegments; k++) {
          const bsLen = bLen / bSegments;
          const bsAngle = branchAngle + (Math.random() - 0.5) * 0.6;
          bxx += Math.cos(bsAngle) * bsLen;
          byy += Math.sin(bsAngle) * bsLen;
          bd += ` L ${bxx.toFixed(1)} ${byy.toFixed(1)}`;
        }
        paths += `<path d="${bd}" stroke="white" stroke-width="${0.5 + Math.random()}" fill="none" opacity="${0.3 + Math.random() * 0.4}"/>`;
      }
    }

    return `<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg" style="position:absolute;top:0;left:0;">${paths}</svg>`;
  }

  // ---- System Crash Effect ----
  function showCrash() {
    const overlay = document.getElementById('crashOverlay');
    overlay.classList.remove('hidden');

    // Show for 3 seconds then transition to spectator
    setTimeout(() => {
      overlay.style.transition = 'opacity 1s ease';
      overlay.style.opacity = '0';
      setTimeout(() => {
        overlay.classList.add('hidden');
        overlay.style.opacity = '1';
        overlay.style.transition = '';
      }, 1000);
    }, 3000);
  }

  // ---- Correct Answer Flash ----
  function showCorrectFlash(message) {
    showResultFlash('correct', message || 'CORRECT');
  }

  // ---- Wrong Answer Flash ----
  function showWrongFlash(message) {
    showResultFlash('wrong', message || 'WRONG');
  }

  function showResultFlash(type, message) {
    const flash = document.getElementById('resultFlash');
    const icon = document.getElementById('resultIcon');
    const text = document.getElementById('resultText');

    flash.className = 'result-flash ' + type + '-flash';
    icon.textContent = type === 'correct' ? '\u2713' : '\u2717';
    text.textContent = message;

    // Auto hide
    setTimeout(() => {
      flash.classList.add('hidden');
    }, 1200);
  }

  return {
    showCrack,
    showCrash,
    showCorrectFlash,
    showWrongFlash,
    showResultFlash
  };
})();