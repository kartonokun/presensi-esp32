import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const PERIOD_TITLES = {
  monthly: 'LAPORAN EVALUASI KEHADIRAN BULANAN',
  quarterly: 'LAPORAN EVALUASI KEHADIRAN TRIWULAN',
  semester: 'LAPORAN EVALUASI KEHADIRAN SEMESTER',
  yearly: 'LAPORAN EVALUASI KEHADIRAN TAHUNAN',
};

function drawSchoolHeader(doc, title, subtitleLines) {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('SISTEM PRESENSI DIGITAL', pageWidth / 2, 14, { align: 'center' });
  doc.setFontSize(14);
  doc.text('SMK NEGERI 3 PANDEGLANG', pageWidth / 2, 20, { align: 'center' });
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text('PROVINSI BANTEN', pageWidth / 2, 25, { align: 'center' });

  doc.setLineWidth(0.6);
  doc.line(14, 28, pageWidth - 14, 28);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(title, pageWidth / 2, 34, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  subtitleLines.forEach((line, idx) => {
    doc.text(line, 14, 41 + idx * 4.5);
  });

  return 41 + subtitleLines.length * 4.5 + 2;
}

export function exportEvaluationPdf({ evalData, scopeLabel = 'Seluruh Sekolah', mode = 'download' }) {
  if (!evalData) return;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const printDate = new Date().toLocaleDateString('id-ID', {
    day: '2-digit', month: 'long', year: 'numeric',
  });

  const title = PERIOD_TITLES[evalData.period?.type] || 'LAPORAN EVALUASI KEHADIRAN';
  const startY = drawSchoolHeader(doc, title, [
    `Periode Evaluasi : ${evalData.period?.label || '-'} (${evalData.period?.effective_days || 0} Hari Kerja Efektif)`,
    `Lingkup Laporan  : ${scopeLabel}`,
    `Tanggal Cetak    : ${printDate}`,
  ]);

  const s = evalData.summary || {};
  autoTable(doc, {
    startY,
    head: [['Rata-rata Kehadiran', 'Total Murid', 'Sangat Baik', 'Baik', 'Perlu Perhatian', 'Perlu Pembinaan']],
    body: [[
      `${s.avg_rate ?? 0}%`,
      s.total_students ?? 0,
      s.sangat_baik_count ?? 0,
      s.baik_count ?? 0,
      s.perlu_perhatian_count ?? 0,
      s.perlu_pembinaan_count ?? 0,
    ]],
    theme: 'grid',
    headStyles: { fillColor: [109, 40, 217], textColor: 255, fontSize: 8, halign: 'center' },
    bodyStyles: { fontSize: 9, fontStyle: 'bold', halign: 'center' },
    margin: { left: 14, right: 14 },
  });

  const rows = (evalData.records || []).map((r, i) => [
    i + 1,
    r.name,
    r.nisn || '-',
    r.class_name || '-',
    r.effective_days,
    r.hadir,
    r.terlambat,
    r.sakit,
    r.izin,
    r.alpa,
    r.tugas_sekolah,
    r.pjj,
    r.pulang_cepat,
    `${r.attendance_rate}%`,
    r.category,
    r.recommendation,
  ]);

  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 5,
    head: [[
      'No', 'Nama Murid', 'NISN', 'Kelas', 'Hari Efektif',
      'Hadir', 'Terlambat', 'Sakit', 'Izin', 'Alpa',
      'Tugas', 'PJJ', 'Plg Cepat', '%', 'Kategori', 'Rekomendasi',
    ]],
    body: rows,
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 1.8 },
    headStyles: { fillColor: [250, 204, 21], textColor: [13, 13, 13], fontStyle: 'bold' },
    columnStyles: {
      0: { halign: 'center', cellWidth: 8 },
      4: { halign: 'center' },
      5: { halign: 'center' },
      6: { halign: 'center' },
      7: { halign: 'center' },
      8: { halign: 'center' },
      9: { halign: 'center' },
      10: { halign: 'center' },
      11: { halign: 'center' },
      12: { halign: 'center' },
      13: { halign: 'center', fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14 },
  });

  const fileName = `evaluasi_kehadiran_${evalData.period?.type || 'laporan'}_${(evalData.period?.academic_year || '').replace('/', '-')}.pdf`;
  if (mode === 'print') {
    doc.autoPrint();
    window.open(doc.output('bloburl'), '_blank');
  } else {
    doc.save(fileName);
  }
}

export function exportStudentDetailPdf(detail, mode = 'download') {
  if (!detail?.student) return;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const printDate = new Date().toLocaleDateString('id-ID', {
    day: '2-digit', month: 'long', year: 'numeric',
  });
  const ev = detail.evaluation || {};

  const startY = drawSchoolHeader(doc, 'LAPORAN DETAIL EVALUASI KEHADIRAN INDIVIDU MURID', [
    `Nama Murid       : ${detail.student.name} (NISN: ${detail.student.nisn || '-'})`,
    `Kelas            : ${detail.student.class_name || '-'}`,
    `Periode Evaluasi : ${detail.period?.label || '-'}`,
    `Tanggal Cetak    : ${printDate}`,
  ]);

  autoTable(doc, {
    startY,
    head: [['Hari Efektif', 'Hadir', 'Terlambat', 'Sakit', 'Izin', 'Alpa', 'Tugas/PJJ', 'Persentase', 'Kategori']],
    body: [[
      ev.effective_days ?? 0,
      ev.hadir ?? 0,
      ev.terlambat ?? 0,
      ev.sakit ?? 0,
      ev.izin ?? 0,
      ev.alpa ?? 0,
      `${ev.tugas_sekolah ?? 0} / ${ev.pjj ?? 0}`,
      `${ev.attendance_rate ?? 0}%`,
      ev.category || '-',
    ]],
    theme: 'grid',
    headStyles: { fillColor: [109, 40, 217], textColor: 255, fontSize: 8, halign: 'center' },
    bodyStyles: { fontSize: 8.5, halign: 'center', fontStyle: 'bold' },
    margin: { left: 14, right: 14 },
  });

  if (detail.follow_ups?.length) {
    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 6,
      head: [['Tanggal', 'Jenis Tindakan', 'Petugas', 'Catatan Pembinaan', 'Status']],
      body: detail.follow_ups.map((f) => [
        f.action_date,
        f.action_type,
        f.officer_name,
        f.notes,
        f.status,
      ]),
      theme: 'grid',
      styles: { fontSize: 8 },
      headStyles: { fillColor: [250, 204, 21], textColor: [13, 13, 13], fontStyle: 'bold' },
      margin: { left: 14, right: 14 },
    });
  }

  if (mode === 'print') {
    doc.autoPrint();
    window.open(doc.output('bloburl'), '_blank');
  } else {
    doc.save(`evaluasi_${(detail.student.name || 'murid').replace(/\s+/g, '_').toLowerCase()}.pdf`);
  }
}
