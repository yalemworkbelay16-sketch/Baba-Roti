import React, { useState, useMemo } from 'react';
import { Award, Printer, X, Star, ShieldCheck, Users } from 'lucide-react';

function buildCertificateHtml({
  honoreeName,
  honoreeRole,
  honoreeDept,
  title,
  message,
  awardBadge,
  issuedBy,
  issuedDate,
  certId,
}) {
  const esc = (s) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const formattedMessage = esc(message)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br/>');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Certificate of Appreciation - ${esc(honoreeName)}</title>
  <style>
    @page { size: A4 landscape; margin: 0; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    html, body { margin: 0; padding: 0; width: 297mm; height: 210mm; background: #fffdf7; font-family: Georgia, 'Times New Roman', serif; }
    .sheet {
      position: relative;
      width: 297mm;
      height: 210mm;
      padding: 12mm;
      background: radial-gradient(circle at 50% 45%, #ffffff 0%, #fffaf0 65%, #fef3c7 100%);
      overflow: hidden;
    }
    .outer-frame {
      position: relative;
      width: 100%;
      height: 100%;
      border: 4px solid #b45309;
      padding: 4mm;
      background: linear-gradient(135deg, rgba(255,255,255,0.92), rgba(255,251,235,0.96));
    }
    .inner-frame {
      position: relative;
      width: 100%;
      height: 100%;
      border: 1.5px solid #1e3a8a;
      padding: 10mm 16mm 8mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      text-align: center;
    }
    .corner {
      position: absolute;
      width: 22mm;
      height: 22mm;
      pointer-events: none;
    }
    .tl { top: 2mm; left: 2mm; }
    .tr { top: 2mm; right: 2mm; transform: scaleX(-1); }
    .bl { bottom: 2mm; left: 2mm; transform: scaleY(-1); }
    .br { bottom: 2mm; right: 2mm; transform: scale(-1, -1); }
    .brand {
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 15pt;
      font-weight: 900;
      letter-spacing: 3.5px;
      color: #0a1b47;
      text-transform: uppercase;
    }
    .brand-sub {
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 8pt;
      letter-spacing: 2.5px;
      color: #b45309;
      font-weight: 700;
      text-transform: uppercase;
      margin-top: 2px;
    }
    .cert-title {
      font-size: 29pt;
      font-weight: 700;
      letter-spacing: 2px;
      color: #1e3a8a;
      text-transform: uppercase;
      margin: 4mm 0 1mm;
    }
    .ribbon {
      display: inline-block;
      background: linear-gradient(90deg, #b45309, #f59e0b, #b45309);
      color: #fff;
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 9pt;
      font-weight: 800;
      letter-spacing: 2px;
      text-transform: uppercase;
      padding: 4px 18px;
      border-radius: 999px;
    }
    .presented {
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 9pt;
      letter-spacing: 2px;
      color: #64748b;
      text-transform: uppercase;
      margin-top: 4mm;
    }
    .honoree {
      font-size: 27pt;
      font-weight: 700;
      color: #0a1b47;
      border-bottom: 2px solid #d97706;
      display: inline-block;
      padding: 0 14mm 2mm;
      margin: 2mm auto 1.5mm;
    }
    .honoree-meta {
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 9.5pt;
      font-weight: 700;
      color: #92400e;
      letter-spacing: 0.6px;
    }
    .citation-title {
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 11pt;
      font-weight: 800;
      color: #1e3a8a;
      margin: 3.5mm 0 2mm;
    }
    .message {
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 10pt;
      line-height: 1.5;
      color: #1e293b;
      max-width: 225mm;
      margin: 0 auto;
    }
    .footer-row {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      margin-top: 5mm;
      padding: 0 6mm;
    }
    .sig-box {
      width: 66mm;
      text-align: center;
      font-family: system-ui, -apple-system, sans-serif;
    }
    .sig-name {
      font-size: 10.5pt;
      font-weight: 800;
      color: #0a1b47;
      margin-bottom: 1.5mm;
    }
    .sig-line {
      border-top: 1.5px solid #475569;
      padding-top: 1.5mm;
      font-size: 8pt;
      color: #475569;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.8px;
    }
    .seal {
      width: 26mm;
      height: 26mm;
      border-radius: 50%;
      background: radial-gradient(circle, #fde68a 0%, #f59e0b 65%, #b45309 100%);
      border: 2px dashed #78350f;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      font-family: system-ui, -apple-system, sans-serif;
      color: #451a03;
      font-weight: 900;
      box-shadow: 0 2px 8px rgba(180,83,9,0.28);
    }
    .cert-meta {
      margin-top: 2.5mm;
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 7.5pt;
      color: #64748b;
      letter-spacing: 0.5px;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="outer-frame">
      <div class="inner-frame">
        <svg class="corner tl" viewBox="0 0 64 64" fill="none">
          <path d="M4 4H44V8H8V44H4V4Z" fill="#b45309"/>
          <path d="M12 12H34V14H14V34H12V12Z" fill="#1e3a8a"/>
          <circle cx="8" cy="8" r="3" fill="#f59e0b"/>
        </svg>
        <svg class="corner tr" viewBox="0 0 64 64" fill="none">
          <path d="M4 4H44V8H8V44H4V4Z" fill="#b45309"/>
          <path d="M12 12H34V14H14V34H12V12Z" fill="#1e3a8a"/>
          <circle cx="8" cy="8" r="3" fill="#f59e0b"/>
        </svg>
        <svg class="corner bl" viewBox="0 0 64 64" fill="none">
          <path d="M4 4H44V8H8V44H4V4Z" fill="#b45309"/>
          <path d="M12 12H34V14H14V34H12V12Z" fill="#1e3a8a"/>
          <circle cx="8" cy="8" r="3" fill="#f59e0b"/>
        </svg>
        <svg class="corner br" viewBox="0 0 64 64" fill="none">
          <path d="M4 4H44V8H8V44H4V4Z" fill="#b45309"/>
          <path d="M12 12H34V14H14V34H12V12Z" fill="#1e3a8a"/>
          <circle cx="8" cy="8" r="3" fill="#f59e0b"/>
        </svg>

        <div>
          <div class="brand">☕ BABA ROTI CAFÉ &amp; BAKERY</div>
          <div class="brand-sub">Official Staff Recognition &amp; Excellence Program</div>
          <div class="cert-title">Certificate of Appreciation</div>
          <div><span class="ribbon">★ ${esc(awardBadge || 'Outstanding Performance & System Mastery')} ★</span></div>
        </div>

        <div>
          <div class="presented">This certificate is proudly presented to</div>
          <div class="honoree">${esc(honoreeName)}</div>
          ${(honoreeRole || honoreeDept) ? `<div class="honoree-meta">${esc([honoreeRole, honoreeDept].filter(Boolean).join(' · '))}</div>` : ''}
          <div class="citation-title">${esc(title)}</div>
          <div class="message">${formattedMessage}</div>
        </div>

        <div>
          <div class="footer-row">
            <div class="sig-box">
              <div class="sig-name">${esc(issuedBy)}</div>
              <div class="sig-line">Issued By · System Administration</div>
            </div>

            <div class="seal">
              <div style="font-size:12pt;line-height:1;">★</div>
              <div style="font-size:6.5pt;letter-spacing:0.6px;margin-top:1px;">BABA ROTI</div>
              <div style="font-size:5.5pt;letter-spacing:0.4px;">VERIFIED AWARD</div>
            </div>

            <div class="sig-box">
              <div class="sig-name">${esc(issuedDate)}</div>
              <div class="sig-line">Management Seal &amp; Award Date</div>
            </div>
          </div>
          <div class="cert-meta">Certificate ID: ${esc(certId)} · Baba Roti Management System · Addis Ababa, Ethiopia</div>
        </div>
      </div>
    </div>
  </div>
  <script>
    window.onload = function () { setTimeout(function () { window.print(); }, 250); };
  </script>
</body>
</html>`;
}

export default function A4CertificateModal({ open, onClose, announcement }) {
  const honorees = useMemo(() => {
    const list = announcement?.honorees || [];
    if (list.length > 0) return list;
    const mentions = announcement?.mentions || [];
    if (mentions.length > 0) return mentions;
    const targets = announcement?.targetUsers || [];
    return targets;
  }, [announcement]);

  const [selectedIdx, setSelectedIdx] = useState(0);

  if (!open || !announcement) return null;

  const isCombined = selectedIdx === -1 && honorees.length > 1;
  const activePerson = isCombined ? null : (honorees[selectedIdx] || honorees[0] || null);
  const honoreeName = isCombined
    ? honorees.map((h) => h.name).join(' & ')
    : (activePerson?.name || 'Valued Staff Member');
  const honoreeRole = isCombined ? 'Team Excellence Recipients' : (activePerson?.role ? String(activePerson.role).toUpperCase() : '');
  const honoreeDept = isCombined ? '' : (activePerson?.department || '');

  const issuedBy =
    announcement.postedByName ||
    announcement.postedBy?.name ||
    'System Administration';
  const issuedDate = new Date(announcement.createdAt || Date.now()).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const certId = `CERT-${new Date(announcement.createdAt || Date.now()).getFullYear()}-${String(announcement._id || 'PREVIEW').slice(-6).toUpperCase()}`;
  const awardBadge = String(announcement.awardBadge || 'Outstanding System Mastery').replace(/^[^\w\s]+\s*/, '');

  const handlePrint = () => {
    const html = buildCertificateHtml({
      honoreeName,
      honoreeRole,
      honoreeDept,
      title: announcement.title,
      message: announcement.message,
      awardBadge,
      issuedBy,
      issuedDate,
      certId,
    });
    const win = window.open('', '_blank', 'width=1120,height=790');
    if (!win) {
      alert('Please allow pop-ups in your browser to print or save the A4 Certificate as PDF.');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  const renderMessageFormatted = (txt) =>
    String(txt || '').split(/(\*\*[^*]+\*\*)/g).map((p, i) =>
      p.startsWith('**') && p.endsWith('**') && p.length > 4 ? (
        <strong key={i} className="font-extrabold text-slate-900">{p.slice(2, -2)}</strong>
      ) : (
        <React.Fragment key={i}>{p}</React.Fragment>
      )
    );

  return (
    <div
      className="fixed inset-0 z-[105] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden rounded-3xl border border-amber-400/60 bg-white dark:bg-[#07122d] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 bg-gradient-to-r from-[#071538] via-[#102a69] to-[#1e3a8a] text-white border-b border-amber-400/40">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400 text-amber-950 shadow-sm">
              <Award size={19} />
            </span>
            <div>
              <h3 className="text-sm sm:text-base font-extrabold tracking-tight">
                A4 Certificate of Appreciation
              </h3>
              <p className="text-[11px] text-amber-200/90">
                Landscape A4 (297 × 210 mm) · Print or Save as PDF
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {honorees.length > 1 && (
              <div className="flex flex-wrap items-center gap-1 rounded-xl bg-white/10 p-1">
                {honorees.map((h, i) => (
                  <button
                    key={h._id || i}
                    type="button"
                    onClick={() => setSelectedIdx(i)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      selectedIdx === i ? 'bg-amber-400 text-amber-950' : 'text-white/85 hover:bg-white/10'
                    }`}
                  >
                    {h.name}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setSelectedIdx(-1)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                    selectedIdx === -1 ? 'bg-amber-400 text-amber-950' : 'text-white/85 hover:bg-white/10'
                  }`}
                >
                  <Users size={11} /> Combined
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 px-4 py-2 text-xs font-black text-amber-950 shadow-md transition"
            >
              <Printer size={14} /> Print / Save A4 PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-1.5 text-white/80 hover:bg-white/15 hover:text-white transition"
              title="Close"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Scrollable A4 Preview Canvas */}
        <div className="flex-1 overflow-y-auto bg-slate-200/80 dark:bg-[#040a1a] p-3 sm:p-6 flex items-center justify-center">
          <div
            className="w-full max-w-[960px] aspect-[297/210] rounded-lg p-3 sm:p-5 shadow-[0_20px_50px_rgba(0,0,0,0.3)]"
            style={{ background: 'radial-gradient(circle at 50% 45%, #ffffff 0%, #fffaf0 65%, #fef3c7 100%)' }}
          >
            {/* Outer Gold Foil Border */}
            <div className="relative h-full w-full border-[4px] border-amber-700 p-1.5 sm:p-2.5 bg-gradient-to-br from-white/95 to-amber-50/95">
              {/* Inner Royal Navy Border */}
              <div className="relative h-full w-full border-[1.5px] border-blue-900 px-4 py-4 sm:px-10 sm:py-6 flex flex-col justify-between text-center">
                {/* Ornate Corner Flourishes */}
                <div className="pointer-events-none absolute top-1.5 left-1.5 h-8 w-8 border-t-[3px] border-l-[3px] border-amber-600" />
                <div className="pointer-events-none absolute top-1.5 right-1.5 h-8 w-8 border-t-[3px] border-r-[3px] border-amber-600" />
                <div className="pointer-events-none absolute bottom-1.5 left-1.5 h-8 w-8 border-b-[3px] border-l-[3px] border-amber-600" />
                <div className="pointer-events-none absolute bottom-1.5 right-1.5 h-8 w-8 border-b-[3px] border-r-[3px] border-amber-600" />

                {/* Top Brand + Title */}
                <div className="space-y-1">
                  <p className="text-xs sm:text-base font-black tracking-[0.22em] text-[#0a1b47] uppercase">
                    ☕ Baba Roti Café &amp; Bakery
                  </p>
                  <p className="text-[8px] sm:text-[10px] font-bold tracking-[0.2em] text-amber-700 uppercase">
                    Official Staff Recognition &amp; Excellence Program
                  </p>
                  <h1 className="pt-1 font-serif text-xl sm:text-4xl font-bold tracking-wider text-blue-900 uppercase">
                    Certificate of Appreciation
                  </h1>
                  <div className="pt-0.5">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-600 via-amber-500 to-amber-600 px-4 py-1 text-[9px] sm:text-[11px] font-black tracking-[0.15em] text-white uppercase shadow-xs">
                      <Star size={11} className="fill-white" /> {awardBadge} <Star size={11} className="fill-white" />
                    </span>
                  </div>
                </div>

                {/* Honoree & Citation Body */}
                <div className="space-y-1.5 sm:space-y-2 my-auto py-2">
                  <p className="text-[9px] sm:text-[11px] font-bold tracking-[0.18em] text-slate-500 uppercase">
                    This certificate is proudly presented to
                  </p>
                  <div>
                    <p className="inline-block border-b-2 border-amber-600 px-6 sm:px-12 pb-1 font-serif text-lg sm:text-3xl font-bold text-[#0a1b47]">
                      {honoreeName}
                    </p>
                  </div>
                  {(honoreeRole || honoreeDept) && (
                    <p className="text-[10px] sm:text-xs font-bold text-amber-800 tracking-wide">
                      {[honoreeRole, honoreeDept].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  <p className="pt-1 text-xs sm:text-sm font-extrabold text-blue-900">
                    {announcement.title}
                  </p>
                  <p className="mx-auto max-w-2xl whitespace-pre-wrap text-[10px] sm:text-[12.5px] leading-relaxed text-slate-700 line-clamp-5">
                    {renderMessageFormatted(announcement.message)}
                  </p>
                </div>

                {/* Signatures & Official Gold Seal */}
                <div>
                  <div className="flex items-end justify-between gap-4 px-2 sm:px-8">
                    <div className="w-36 sm:w-56 text-center">
                      <p className="text-[10px] sm:text-xs font-extrabold text-[#0a1b47] mb-1 truncate">{issuedBy}</p>
                      <div className="border-t border-slate-500 pt-1 text-[8px] sm:text-[9.5px] font-bold uppercase tracking-wider text-slate-600">
                        Issued By · Administration
                      </div>
                    </div>

                    <div className="flex h-14 w-14 sm:h-20 sm:w-20 shrink-0 flex-col items-center justify-center rounded-full border-2 border-dashed border-amber-900 bg-gradient-to-br from-yellow-200 via-amber-400 to-amber-600 text-amber-950 shadow-md">
                      <ShieldCheck size={16} />
                      <span className="text-[7px] sm:text-[8px] font-black tracking-wider mt-0.5">BABA ROTI</span>
                      <span className="text-[6px] sm:text-[7px] font-bold">VERIFIED</span>
                    </div>

                    <div className="w-36 sm:w-56 text-center">
                      <p className="text-[10px] sm:text-xs font-extrabold text-[#0a1b47] mb-1">{issuedDate}</p>
                      <div className="border-t border-slate-500 pt-1 text-[8px] sm:text-[9.5px] font-bold uppercase tracking-wider text-slate-600">
                        Award Date &amp; Official Seal
                      </div>
                    </div>
                  </div>
                  <p className="mt-2 text-[8px] sm:text-[9px] text-slate-500 tracking-wide">
                    Certificate ID: {certId} · Baba Roti Café Management System · Addis Ababa, Ethiopia
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
