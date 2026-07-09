// ============================================================
//  export.js — PDF, JPG, JSON export
// ============================================================

// ── PDF export via jsPDF ──────────────────────────────────────
export function exportPDF(pages, E) {
  import('./utils.js').then(({ toast }) => {
    toast('Generating PDF…', 'inf');
    try {
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
      const pw  = pdf.internal.pageSize.getWidth();
      const ph  = pdf.internal.pageSize.getHeight();

      pages.forEach((pg, i) => {
        if (i > 0) pdf.addPage();
        pdf.addImage(pg.cv.toDataURL('image/jpeg', .92), 'JPEG', 0, 0, pw, ph);
        pdf.setFontSize(8); pdf.setTextColor(150);
        const title = (E.courseRecord?.name || 'Notebook') + ' — Page ' + (i + 1) + ' of ' + pages.length;
        pdf.text(title, pw / 2, ph - 8, { align: 'center' });
      });

      const filename = (E.courseRecord?.name || 'notes').replace(/\s+/g, '-') + '-notes.pdf';
      pdf.save(filename);
      toast('PDF exported!');
    } catch (err) {
      console.error(err);
      import('./utils.js').then(({ toast }) => toast('PDF export failed.', 'err'));
    }
  });
}

// ── JPG export of current page ────────────────────────────────
export function exportJPG(pages, E) {
  import('./utils.js').then(({ toast }) => {
    const cv = pages[E.pgIdx]?.cv;
    if (!cv) return;
    const a  = document.createElement('a');
    a.href     = cv.toDataURL('image/jpeg', .95);
    a.download = (E.courseRecord?.name || 'notes').replace(/\s+/g, '-') + '-page' + (E.pgIdx + 1) + '.jpg';
    a.click();
    toast('JPG downloaded!');
  });
}

// ── JSON backup export ────────────────────────────────────────
export function exportJSON(courseRecord, pages) {
  import('./utils.js').then(({ toast }) => {
    // Embed current canvas data as base64 in the export
    const pagesData = pages.map((pg, i) => ({
      page_index:   i,
      mode:         pg.mode,
      storage_path: pg.storagePath || null,
      canvas_data:  pg.cv.toDataURL('image/png'), // embed for offline backup
    }));

    const blob = new Blob(
      [JSON.stringify({ exportedAt: new Date().toISOString(), course: courseRecord, pages: pagesData }, null, 2)],
      { type: 'application/json' }
    );
    const a    = document.createElement('a');
    a.href     = URL.createObjectURL(blob);
    a.download = (courseRecord?.name || 'notes').replace(/\s+/g, '-') + '-backup.json';
    a.click();
    URL.revokeObjectURL(a.href);
    toast('Backup exported!');
  });
}
