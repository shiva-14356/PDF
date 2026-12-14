# Release verification

Tested on Chromium 131 with synthetic sample files. The test server mirrored the exact pinned dependency downloads; ordinary browsers fetch the same versions directly. No personal documents were used.

## Browser checks

- 31 catalog entries, per-tool navigation, and responsive layout at 375 px.
- Selected a real two-page PDF, rendered preview, extracted page 2 and opened the downloaded one-page PDF.
- Confirmed unsupported PDF/A, AI Summary and Translate pages have no run button.

## Engine and output checks

Browser-generated outputs opened and were inspected for merge, split, rotate, watermark, numbering, crop, annotations, signing, organization, image-to-PDF, scan, JPG/ZIP output, raster compression, DOCX, PDF from Word text, PPTX, PDF from slide text, XLSX, PDF from sheet values, Markdown, text comparison, forms, redaction, English OCR, PDF repair, encryption and decryption. HTML print handoff generated a sanitized print document; the operating system’s final Save as PDF dialog was not automated.

- Verified out-of-order pages, duplicates, page rotation and the resulting crop width.
- Compressed a large image-based document and checked the result was smaller.
- Recovered a synthetic PDF with a damaged cross-reference pointer; opened both pages.
- Verified AES-256 with an independent PDF reader, rejected an incorrect password and reopened the unlocked copy.
- Verified that the redacted output had no extractable source text. Review pixel coverage before using redaction on sensitive files.
- Confirmed the DOCX ZIP contains the expected document text and valid Office package structure.

These are fixture tests, not guarantees for all encodings, damaged documents or browser versions.
