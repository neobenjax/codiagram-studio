/**
 * Client-side Export Utilities for SVG, PNG, JPG, and PDF.
 * Works for any diagram modeler that exposes saveSVG().
 */

function triggerDownload(blobOrUrl, filename) {
  const url = typeof blobOrUrl === 'string' ? blobOrUrl : URL.createObjectURL(blobOrUrl);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  if (typeof blobOrUrl !== 'string') {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

function parseSvgDimensions(svgString) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgString, 'image/svg+xml');
  const svgEl = doc.documentElement;
  let width = parseFloat(svgEl.getAttribute('width')) || 0;
  let height = parseFloat(svgEl.getAttribute('height')) || 0;
  const vb = svgEl.getAttribute('viewBox');
  if ((!width || !height) && vb) {
    const parts = vb.trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4) {
      width = parts[2];
      height = parts[3];
    }
  }
  return {
    width: Math.max(200, Math.round(width || 1200)),
    height: Math.max(150, Math.round(height || 800))
  };
}

function svgToCanvas(svgString, scale = 2, { transparent = false } = {}) {
  return new Promise((resolve, reject) => {
    const { width, height } = parseSvgDimensions(svgString);
    const svgBlob = new Blob([ svgString ], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext('2d');
      if (!transparent) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve({ canvas, width, height });
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to render SVG to image: ' + (err?.message || 'unknown error')));
    };
    img.src = url;
  });
}

/**
 * Builds a minimal, valid PDF 1.4 document embedding a JPEG image.
 */
function buildPdfFromJpeg(jpegBytes, imgWidth, imgHeight) {

  // Fit to landscape/portrait page in points (72 pt/in)
  const pageW = Math.max(300, Math.min(1440, imgWidth));
  const pageH = Math.max(200, Math.round((pageW / imgWidth) * imgHeight));

  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [ 0 ];
  let byteLen = 0;

  function pushStr(str) {
    const bytes = encoder.encode(str);
    chunks.push(bytes);
    byteLen += bytes.length;
  }

  function pushBytes(bytes) {
    chunks.push(bytes);
    byteLen += bytes.length;
  }

  function startObj(id) {
    offsets[id] = byteLen;
    pushStr(`${id} 0 obj\n`);
  }

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  startObj(1);
  pushStr('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  startObj(2);
  pushStr('<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  startObj(3);
  pushStr(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`);

  startObj(4);
  pushStr(`<< /Type /XObject /Subtype /Image /Width ${imgWidth} /Height ${imgHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`);
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  const contentStream = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
  startObj(5);
  pushStr(`<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

  const xrefStart = byteLen;
  pushStr('xref\n0 6\n0000000000 65535 f \n');
  for (let i = 1; i <= 5; i++) {
    pushStr(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
  }
  pushStr(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

  return new Blob(chunks, { type: 'application/pdf' });
}

export async function generateExportPreviewDataUrl(svgString, format = 'png', { transparentPng = true } = {}) {
  const fmt = String(format || 'png').toLowerCase();
  const { width, height } = parseSvgDimensions(svgString);
  if (fmt === 'svg') {
    const encoded = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgString);
    return { dataUrl: encoded, width, height, format: 'svg' };
  }
  const { canvas } = await svgToCanvas(svgString, 1.5, { transparent: fmt === 'png' && transparentPng });
  if (fmt === 'png') {
    return { dataUrl: canvas.toDataURL('image/png'), width, height, format: 'png' };
  }
  return { dataUrl: canvas.toDataURL('image/jpeg', 0.92), width, height, format: fmt };
}

export async function renderDiagramBlob(svgString, format, baseName = 'diagram', { transparentPng = true } = {}) {
  const fmt = String(format || '').toLowerCase();
  if (fmt === 'svg') {
    return {
      blob: new Blob([ svgString ], { type: 'image/svg+xml;charset=utf-8' }),
      filename: `${baseName}.svg`,
      mimeType: 'image/svg+xml'
    };
  }

  const { canvas } = await svgToCanvas(svgString, 2, { transparent: fmt === 'png' && transparentPng });

  if (fmt === 'png') {
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
    return { blob, filename: `${baseName}.png`, mimeType: 'image/png' };
  }

  if (fmt === 'jpg' || fmt === 'jpeg') {
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.92));
    return { blob, filename: `${baseName}.jpg`, mimeType: 'image/jpeg' };
  }

  if (fmt === 'pdf') {
    const jpegBlob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.92));
    const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
    const pdfBlob = buildPdfFromJpeg(jpegBytes, canvas.width, canvas.height);
    return { blob: pdfBlob, filename: `${baseName}.pdf`, mimeType: 'application/pdf' };
  }

  throw new Error(`Unsupported export format: ${format}`);
}

export async function exportDiagramAs(svgString, format, baseName = 'diagram', options = {}) {
  const { blob, filename, mimeType } = await renderDiagramBlob(svgString, format, baseName, options);
  triggerDownload(blob, filename);
  return { blob, filename, mimeType };
}
