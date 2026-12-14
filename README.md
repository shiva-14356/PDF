# PDFMATE — PDF work, made simple.

Static, account-free PDF tools. Documents and passwords stay in the browser. Engine code, WebAssembly and OCR models are loaded from pinned external packages only when needed. No upload endpoint, analytics, payments or API key.

## Deploy

Publish **main / (root)** in **Settings → Pages**. The default site is https://shiva-14356.github.io/PDF/. '.nojekyll' keeps assets available as static files. Do not set a custom domain until a domain you control resolves and has been verified in GitHub; then configure HTTPS in Pages. The previously listed pdfsp.org does not resolve.

For development, serve the folder with `python -m http.server 8000`. Use a current version of Chrome, Edge or Firefox. A local HTTP server is needed for ES modules and workers; do not open index.html with a file URL.

## Scope and limitations

The catalog includes all 31 requested items. A tool marked **limited** produces the specific output in its description, not high-fidelity output in all cases. **Not available** does not accept files.

- PDF to DOCX is editable text, not a re-creation of page layout. PDF to PPTX is one fitted image per slide. PPTX, DOCX and spreadsheet to PDF are basic text/value exports. PDF-to-Excel columns and Markdown headings/tables are inferred. Non-Latin text may need an embedded-font renderer in text-to-PDF tools.
- HTML print uses an allowlist of text elements and the browser's Save as PDF dialog. It does not fetch remote pages, scripts, styles, or embedded assets.
- OCR uses an English model, produces an invisible text layer, and can misread characters. Compare locates text lines, not pixel or layout changes.
- Organize manages one PDF at a time; use Merge to add other documents first. Crop hides margins; it is not redaction. Visual signatures are not certificate-based.
- Redaction is performed on pixels and rebuilds the entire output from page images, without original source objects or text. Confirm all sensitive areas were covered before sharing. No output from this tool preserves interactive forms or selectable text.
- Password protection uses QPDF AES-256. Unlock requires the password and permission. Repair is best effort; preserve the original and visually check results.
- PDF/A conversion (with actual conformance validation), general AI summarization, and multilingual layout-preserving PDF translation are not enabled. No external processing service or paid account is configured.
