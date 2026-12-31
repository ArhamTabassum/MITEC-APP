// iPhone and iPad add their own footer (site link, date, page number) to anything printed from a web page,
// and a page cannot switch it off. So on those devices the document is turned into a PDF inside the app
// and handed to the share sheet. Every other device keeps the normal print dialog.

const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const PAGE_W = 794;                // A4 width in CSS px, the width the print layout is made for
const MM = PAGE_W / 210;           // CSS px per mm
const MARGIN = 12;                 // mm, same as the print stylesheet
const PAGE_H = (297 - 2 * MARGIN) * MM; // usable height of one page, px

async function makePdf(el: HTMLElement, name: string): Promise<File> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas-pro'), import('jspdf')]);
  let breaks: number[] = [];
  const canvas = await html2canvas(el, {
    scale: 2, backgroundColor: '#ffffff', windowWidth: PAGE_W, windowHeight: 1123, logging: false,
    onclone: (doc, clone) => {
      // Lay the copy out exactly like print: apply every @media print rule of the app as a normal rule.
      let css = '';
      for (const sheet of Array.from(document.styleSheets)) {
        let rules: CSSRuleList;
        try { rules = sheet.cssRules; } catch { continue; }
        for (const r of Array.from(rules)) if (r instanceof CSSMediaRule && r.conditionText.trim() === 'print') css += Array.from(r.cssRules).map(x => x.cssText).join('\n');
      }
      doc.head.appendChild(doc.createElement('style')).textContent = css + '\nmain>*{animation:none!important}';
      doc.documentElement.dataset.theme = 'light';
      // Places where a page may end: the bottom of each row or block.
      const top = clone.getBoundingClientRect().top;
      breaks = Array.from(clone.querySelectorAll('tr,.inv-row,.inv-line,.doc-head,.bill,.sums,.terms,.inv-parties,.inv-sums,.inv-notes,.inv-banner'))
        .map(n => n.getBoundingClientRect().bottom - top).sort((a, b) => a - b);
    },
  });
  const scale = 2, total = canvas.height / scale, width = canvas.width / scale;
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  for (let pos = 0, page = 0; pos < total - 1; page++) {
    let end = total;
    if (total - pos > PAGE_H) {
      const fit = breaks.filter(b => b > pos + PAGE_H / 3 && b <= pos + PAGE_H);
      end = fit.length ? fit[fit.length - 1] + 1 : pos + PAGE_H;
    }
    const part = document.createElement('canvas');
    part.width = canvas.width; part.height = Math.round((end - pos) * scale);
    const ctx = part.getContext('2d')!;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, part.width, part.height);
    ctx.drawImage(canvas, 0, Math.round(pos * scale), canvas.width, part.height, 0, 0, part.width, part.height);
    if (page) pdf.addPage();
    pdf.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', MARGIN, MARGIN, width / MM, (end - pos) / MM);
    pos = end;
  }
  return new File([pdf.output('blob')], name + '.pdf', { type: 'application/pdf' });
}

// Small full-screen message, built here so the pages and their styles stay untouched.
function overlay(text: string) {
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:0;z-index:1000;display:grid;place-items:center;padding:20px;background:#000a';
  const card = box.appendChild(document.createElement('div'));
  card.style.cssText = 'display:grid;gap:10px;width:100%;max-width:340px;padding:20px;border-radius:16px;background:#fff;color:#172033;text-align:center;font:16px system-ui,sans-serif';
  card.appendChild(document.createElement('b')).textContent = text;
  document.body.appendChild(box);
  const button = (label: string, main: boolean, on: () => void) => {
    const b = card.appendChild(document.createElement('button'));
    b.textContent = label; b.onclick = on;
    b.style.cssText = `min-height:48px;margin:0;border-radius:12px;font:600 16px system-ui,sans-serif;${main ? 'background:#2563eb;color:#fff;border:0' : 'background:#fff;color:#172033;border:1px solid #dde3ee'}`;
  };
  return { card, button, close: () => box.remove(), say: (t: string) => { card.firstChild!.textContent = t; } };
}

// The "Download PDF / Print" button. `selector` is the document on the page (.doc or .inv).
export async function printDoc(selector: string) {
  const el = document.querySelector<HTMLElement>(selector);
  if (!isIOS || !el) { window.print(); return; }
  const ui = overlay('Preparing PDF…');
  try {
    const file = await makePdf(el, document.title || 'MITEC');
    ui.say('PDF is ready');
    // Sharing must start from a tap, so it gets its own button.
    ui.button('Share / Save PDF', true, async () => {
      try {
        if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
        else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); }
        ui.close();
      } catch (e) { if ((e as Error).name !== 'AbortError') ui.say('Could not share the PDF. Try again.'); }
    });
    ui.button('Close', false, ui.close);
  } catch {
    ui.close(); window.print();
  }
}
