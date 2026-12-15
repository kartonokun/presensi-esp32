import React, { useState, useEffect } from 'react';
import { X, Printer, Download, Loader2, Calendar, Plus, Trash2, Save, CheckCircle2 } from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import api from '../lib/api';
import { exportStudentDetailPdf } from '../lib/evaluationExport';

export const CATEGORY_BADGE = {
  'Sangat Baik':     'bg-emerald-100 border-emerald-600 text-emerald-800',
  'Baik':            'bg-blue-100 border-blue-600 text-blue-800',
  'Perlu Perhatian': 'bg-amber-100 border-amber-600 text-amber-800',
  'Perlu Pembinaan': 'bg-rose-100 border-rose-600 text-rose-800',
};

export const ACTION_TYPES = [
  'Monitoring Wali Kelas',
  'Konseling Guru BK',
  'Komunikasi dengan Orang Tua',
  'Pemanggilan Orang Tua',
  'Pembinaan Kedisiplinan',
  'Tindakan Lainnya',
];

export const FOLLOW_UP_STATUSES = [
  'Belum Ditindaklanjuti',
  'Sedang Diproses',
  'Selesai',
];

export function StudentDetailModal({ isOpen, onClose, studentId, periodParams }) {
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState(null);

  useEffect(() => {
    if (!isOpen || !studentId) return;
    setLoading(true);
    api.get(`/evaluations/students/${studentId}`, { params: periodParams })
      .then((res) => setDetail(res.data))
      .catch(() => setDetail(null))
      .finally(() => setLoading(false));
  }, [isOpen, studentId, JSON.stringify(periodParams)]);

  if (!isOpen) return null;

  const ev = detail?.evaluation;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="fixed inset-0" onClick={onClose} />
      <div className="bg-[#f2ede4] w-full max-w-4xl max-h-[90vh] border-[3px] border-black rounded-2xl shadow-[8px_8px_0_#0d0d0d] overflow-hidden relative z-10 flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b-[2.5px] border-black bg-white">
          <div>
            <h3 className="text-lg font-black text-[#0d0d0d]">
              {detail?.student?.name || 'Detail Evaluasi Murid'}
            </h3>
            {detail?.student && (
              <p className="text-xs font-bold text-gray-600">
                NISN: {detail.student.nisn || '-'} · Kelas: {detail.student.class_name || '-'} · {detail.period?.label}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {detail && (
              <>
                <button
                  type="button"
                  onClick={() => exportStudentDetailPdf(detail, 'print')}
                  className="nb-btn nb-btn-white !py-1.5 !px-3 !text-xs"
                >
                  <Printer size={14} /> Cetak PDF
                </button>
                <button
                  type="button"
                  onClick={() => exportStudentDetailPdf(detail, 'download')}
                  className="nb-btn nb-btn-purple !py-1.5 !px-3 !text-xs"
                >
                  <Download size={14} /> Unduh PDF
                </button>
              </>
            )}
            <button type="button" onClick={onClose} className="p-1.5 rounded-md border-2 border-black bg-white hover:bg-gray-100">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {loading ? (
            <div className="py-16 flex items-center justify-center gap-2 font-bold text-gray-600">
              <Loader2 className="animate-spin" size={20} /> Memuat detail evaluasi...
            </div>
          ) : !detail ? (
            <div className="py-10 text-center font-bold text-rose-600">Gagal memuat detail murid.</div>
          ) : (
            <>
              {/* Statistik ringkas */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="nb-card p-3 bg-white">
                  <div className="text-[11px] font-bold text-gray-500 uppercase">Persentase</div>
                  <div className="text-2xl font-black text-[#6d28d9]">{ev?.attendance_rate ?? 0}%</div>
                  <span className={`nb-badge mt-1 text-[10px] ${CATEGORY_BADGE[ev?.category] || ''}`}>
                    {ev?.category || '-'}
                  </span>
                </div>
                <div className="nb-card p-3 bg-white">
                  <div className="text-[11px] font-bold text-gray-500 uppercase">Hadir / Terlambat</div>
                  <div className="text-xl font-black text-[#0d0d0d]">{ev?.hadir ?? 0} / {ev?.terlambat ?? 0}</div>
                  <div className="text-[11px] font-semibold text-gray-500">Dari {ev?.effective_days ?? 0} hari efektif</div>
                </div>
                <div className="nb-card p-3 bg-white">
                  <div className="text-[11px] font-bold text-gray-500 uppercase">Sakit / Izin / Alpa</div>
                  <div className="text-xl font-black text-[#0d0d0d]">{ev?.sakit ?? 0} / {ev?.izin ?? 0} / {ev?.alpa ?? 0}</div>
                  <div className="text-[11px] font-semibold text-gray-500">Pulang cepat: {ev?.pulang_cepat ?? 0}x</div>
                </div>
                <div className="nb-card p-3 bg-white">
                  <div className="text-[11px] font-bold text-gray-500 uppercase">Rekomendasi</div>
                  <div className="text-xs font-extrabold text-[#0d0d0d] mt-1">{ev?.recommendation || '-'}</div>
                </div>
              </div>

              {/* Grafik perkembangan 6 bulan */}
              <div className="nb-card p-4 bg-white">
                <h4 className="text-xs font-black uppercase tracking-wider text-gray-700 mb-3">
                  Grafik Perkembangan Kehadiran (6 Bulan Terakhir)
                </h4>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={detail.monthly_trend || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fontWeight: 700 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fontWeight: 700 }} />
                      <Tooltip formatter={(val) => [`${val}%`, 'Kehadiran']} />
                      <Area type="monotone" dataKey="rate" stroke="#6d28d9" strokeWidth={2.5} fill="#ddd6fe" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Riwayat presensi */}
              <div className="nb-card p-4 bg-white">
                <h4 className="text-xs font-black uppercase tracking-wider text-gray-700 mb-3">
                  Riwayat Presensi Periode Ini ({detail.history?.length || 0} catatan)
                </h4>
                <div className="max-h-48 overflow-y-auto border border-black/15 rounded-lg">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#e5dfd6] font-black sticky top-0">
                      <tr>
                        <th className="p-2">Tanggal</th>
                        <th className="p-2">Waktu</th>
                        <th className="p-2">Jenis</th>
                        <th className="p-2">Status</th>
                        <th className="p-2">Sumber</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/10">
                      {(detail.history || []).length === 0 ? (
                        <tr><td colSpan={5} className="p-4 text-center text-gray-400 font-bold">Belum ada catatan presensi.</td></tr>
                      ) : detail.history.map((h) => (
                        <tr key={h.id}>
                          <td className="p-2 font-bold">{h.date}</td>
                          <td className="p-2 font-mono">{h.time}</td>
                          <td className="p-2 uppercase font-bold">{h.type === 'in' ? 'Masuk' : 'Pulang'}</td>
                          <td className="p-2 font-bold uppercase">{h.status}</td>
                          <td className="p-2 text-gray-600">{h.source === 'manual' ? 'Manual' : h.device_name}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Riwayat tindak lanjut */}
              <div className="nb-card p-4 bg-white">
                <h4 className="text-xs font-black uppercase tracking-wider text-gray-700 mb-3">
                  Riwayat Tindak Lanjut Kedisiplinan ({detail.follow_ups?.length || 0})
                </h4>
                {(detail.follow_ups || []).length === 0 ? (
                  <p className="text-xs font-bold text-gray-400">Belum ada catatan tindak lanjut untuk murid ini.</p>
                ) : (
                  <div className="space-y-2">
                    {detail.follow_ups.map((f) => (
                      <div key={f.id} className="p-3 rounded-lg border-2 border-black/15 bg-[#faf8f5] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-black text-[#0d0d0d]">{f.action_type} · <span className="text-gray-500">{f.action_date}</span></div>
                          <div className="text-xs text-gray-700 mt-0.5">{f.notes}</div>
                          <div className="text-[11px] font-bold text-gray-500 mt-0.5">Petugas: {f.officer_name}</div>
                        </div>
                        <span className="nb-badge bg-purple-100 border-purple-600 text-purple-800 text-[10px] self-start">
                          {f.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function FollowUpModal({ isOpen, onClose, studentRow, period, currentUser, onSaved }) {
  const [form, setForm] = useState({
    action_type: 'Monitoring Wali Kelas',
    officer_name: currentUser?.name || '',
    notes: '',
    action_date: new Date().toISOString().slice(0, 10),
    status: 'Belum Ditindaklanjuti',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setForm({
        action_type: currentUser?.role === 'guru_bk' ? 'Konseling Guru BK' : 'Monitoring Wali Kelas',
        officer_name: currentUser?.name || '',
        notes: '',
        action_date: new Date().toISOString().slice(0, 10),
        status: 'Belum Ditindaklanjuti',
      });
      setError('');
    }
  }, [isOpen, studentRow?.student_id]);

  if (!isOpen || !studentRow) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.post('/evaluations/follow-ups', {
        student_id: studentRow.student_id,
        period_type: period?.type || 'monthly',
        period_label: period?.label || '-',
        academic_year: period?.academic_year || '-',
        attendance_rate: studentRow.attendance_rate,
        category: studentRow.category,
        ...form,
      });
      onSaved?.();
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal menyimpan tindak lanjut.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="fixed inset-0" onClick={onClose} />
      <div className="bg-[#f2ede4] w-full max-w-lg border-[3px] border-black rounded-2xl shadow-[8px_8px_0_#0d0d0d] overflow-hidden relative z-10">
        <div className="flex items-center justify-between px-5 py-4 border-b-[2.5px] border-black bg-white">
          <h3 className="text-lg font-black text-[#0d0d0d]">Tindak Lanjut Kedisiplinan</h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-md border-2 border-black bg-white">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {error && <div className="p-3 rounded-lg bg-rose-100 border-2 border-rose-600 text-xs font-bold text-rose-800">{error}</div>}

          <div className="grid grid-cols-2 gap-3 bg-white p-3 rounded-xl border-2 border-black">
            <div>
              <div className="text-[10px] font-bold text-gray-500 uppercase">Nama Murid</div>
              <div className="text-xs font-black">{studentRow.name}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold text-gray-500 uppercase">NISN / Kelas</div>
              <div className="text-xs font-black">{studentRow.nisn || '-'} · {studentRow.class_name}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold text-gray-500 uppercase">Persentase Kehadiran</div>
              <div className="text-xs font-black text-[#6d28d9]">{studentRow.attendance_rate}%</div>
            </div>
            <div>
              <div className="text-[10px] font-bold text-gray-500 uppercase">Kategori Kedisiplinan</div>
              <span className={`nb-badge text-[10px] ${CATEGORY_BADGE[studentRow.category] || ''}`}>{studentRow.category}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase text-gray-700 mb-1">Jenis Tindakan</label>
              <select
                value={form.action_type}
                onChange={(e) => setForm((f) => ({ ...f, action_type: e.target.value }))}
                className="nb-input"
              >
                {ACTION_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-gray-700 mb-1">Tanggal Tindakan</label>
              <input
                type="date"
                required
                value={form.action_date}
                onChange={(e) => setForm((f) => ({ ...f, action_date: e.target.value }))}
                className="nb-input"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase text-gray-700 mb-1">Petugas Penanggung Jawab</label>
              <input
                type="text"
                required
                value={form.officer_name}
                onChange={(e) => setForm((f) => ({ ...f, officer_name: e.target.value }))}
                className="nb-input"
                placeholder="Nama Wali Kelas / Guru BK"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-gray-700 mb-1">Status Tindak Lanjut</label>
              <select
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                className="nb-input"
              >
                {FOLLOW_UP_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-gray-700 mb-1">Catatan atau Hasil Evaluasi</label>
            <textarea
              required
              rows={3}
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              className="nb-input !h-auto py-2"
              placeholder="Tuliskan hasil observasi, konseling, atau rencana pembinaan..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="nb-btn nb-btn-white">Batal</button>
            <button type="submit" disabled={saving} className="nb-btn nb-btn-purple">
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
              Simpan Tindakan
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function EvaluationConfigModal({ isOpen, onClose, config, academicYear, onSaved }) {
  const [form, setForm] = useState(config || null);
  const [holidays, setHolidays] = useState([]);
  const [newHoliday, setNewHoliday] = useState({ start_date: '', end_date: '', name: '', type: 'school' });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setForm(config ? JSON.parse(JSON.stringify(config)) : null);
    setMsg('');
    api.get('/holidays').then((res) => setHolidays(res.data || [])).catch(() => {});
  }, [isOpen, config]);

  if (!isOpen || !form) return null;

  const saveConfig = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    try {
      await api.post('/evaluations/config', form);
      setMsg('Konfigurasi kategori & rumus berhasil disimpan.');
      onSaved?.();
    } catch (err) {
      setMsg(err.response?.data?.message || 'Gagal menyimpan konfigurasi.');
    } finally {
      setSaving(false);
    }
  };

  const addHoliday = async (e) => {
    e.preventDefault();
    if (!newHoliday.start_date || !newHoliday.name) return;
    setMsg('');
    try {
      const res = await api.post('/holidays', {
        start_date: newHoliday.start_date,
        end_date: newHoliday.end_date || newHoliday.start_date,
        name: newHoliday.name,
        type: newHoliday.type,
        academic_year: academicYear,
      });
      const listRes = await api.get('/holidays');
      setHolidays(listRes.data || []);
      setNewHoliday({ start_date: '', end_date: '', name: '', type: 'school' });
      setMsg(res.data?.message || 'Hari libur berhasil ditambahkan.');
      onSaved?.();
    } catch (err) {
      setMsg(err.response?.data?.message || 'Gagal menambah hari libur.');
    }
  };

  const removeHoliday = async (id) => {
    await api.delete(`/holidays/${id}`);
    setHolidays((prev) => prev.filter((h) => h.id !== id));
    onSaved?.();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="fixed inset-0" onClick={onClose} />
      <div className="bg-[#f2ede4] w-full max-w-3xl max-h-[90vh] border-[3px] border-black rounded-2xl shadow-[8px_8px_0_#0d0d0d] overflow-hidden relative z-10 flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b-[2.5px] border-black bg-white">
          <h3 className="text-lg font-black text-[#0d0d0d]">Konfigurasi SOP Evaluasi & Kalender Hari Libur</h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-md border-2 border-black bg-white">
            <X size={16} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {msg && (
            <div className="p-3 rounded-lg bg-emerald-100 border-2 border-emerald-600 text-xs font-bold text-emerald-900 flex items-center gap-2">
              <CheckCircle2 size={15} /> {msg}
            </div>
          )}

          <form onSubmit={saveConfig} className="nb-card p-4 bg-white space-y-4">
            <h4 className="text-xs font-black uppercase tracking-wider text-gray-700">1. Standar Batas Kategori Persentase (%)</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-gray-600 mb-1">Minimal Sangat Baik (%)</label>
                <input
                  type="number" step="0.1"
                  value={form.thresholds.sangat_baik}
                  onChange={(e) => setForm((f) => ({ ...f, thresholds: { ...f.thresholds, sangat_baik: Number(e.target.value) } }))}
                  className="nb-input"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-600 mb-1">Minimal Baik (%)</label>
                <input
                  type="number" step="0.1"
                  value={form.thresholds.baik}
                  onChange={(e) => setForm((f) => ({ ...f, thresholds: { ...f.thresholds, baik: Number(e.target.value) } }))}
                  className="nb-input"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-600 mb-1">Minimal Perlu Perhatian (%)</label>
                <input
                  type="number" step="0.1"
                  value={form.thresholds.cukup}
                  onChange={(e) => setForm((f) => ({ ...f, thresholds: { ...f.thresholds, cukup: Number(e.target.value) } }))}
                  className="nb-input"
                />
              </div>
            </div>

            <h4 className="text-xs font-black uppercase tracking-wider text-gray-700 pt-2">2. Metode Perhitungan Status & Hari Aktif (SOP Sekolah)</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-gray-600 mb-1">Perlakuan Status Sakit</label>
                <select
                  value={form.formula.sick_rule}
                  onChange={(e) => setForm((f) => ({ ...f, formula: { ...f.formula, sick_rule: e.target.value } }))}
                  className="nb-input"
                >
                  <option value="absent_in_denominator">Ketidakhadiran beralasan (masuk pembagi)</option>
                  <option value="exclude_from_denominator">Kecualikan dari pembagi hari efektif</option>
                  <option value="count_as_present">Dihitung hadir</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-600 mb-1">Perlakuan Status Izin</label>
                <select
                  value={form.formula.excused_rule}
                  onChange={(e) => setForm((f) => ({ ...f, formula: { ...f.formula, excused_rule: e.target.value } }))}
                  className="nb-input"
                >
                  <option value="absent_in_denominator">Ketidakhadiran beralasan (masuk pembagi)</option>
                  <option value="exclude_from_denominator">Kecualikan dari pembagi hari efektif</option>
                  <option value="count_as_present">Dihitung hadir</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-600 mb-1">Tugas Sekolah</label>
                <select
                  value={form.formula.school_duty_rule}
                  onChange={(e) => setForm((f) => ({ ...f, formula: { ...f.formula, school_duty_rule: e.target.value } }))}
                  className="nb-input"
                >
                  <option value="count_as_present">Dihitung hadir resmi</option>
                  <option value="exclude_from_denominator">Kecualikan dari pembagi hari efektif</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-600 mb-1">Pembelajaran Jarak Jauh (PJJ)</label>
                <select
                  value={form.formula.pjj_rule}
                  onChange={(e) => setForm((f) => ({ ...f, formula: { ...f.formula, pjj_rule: e.target.value } }))}
                  className="nb-input"
                >
                  <option value="count_as_present">Dihitung hadir resmi</option>
                  <option value="exclude_from_denominator">Kecualikan dari pembagi hari efektif</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-600 mb-1">Hari Belajar Efektif</label>
                <select
                  value={form.formula.active_days}
                  onChange={(e) => setForm((f) => ({ ...f, formula: { ...f.formula, active_days: e.target.value } }))}
                  className="nb-input"
                >
                  <option value="mon_fri">Senin - Jumat (Sabtu & Minggu Libur)</option>
                  <option value="mon_sat">Senin - Sabtu (Minggu Libur)</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end">
              <button type="submit" disabled={saving} className="nb-btn nb-btn-purple">
                {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                Simpan Konfigurasi SOP
              </button>
            </div>
          </form>

          {/* Kalender Akademik & Hari Libur */}
          <div className="nb-card p-4 bg-white space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-gray-700 flex items-center gap-2">
              <Calendar size={14} /> Kalender Akademik & Hari Libur
            </h4>
            <form onSubmit={addHoliday} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
              <div className="sm:col-span-3">
                <label className="block text-[10px] font-black uppercase text-gray-500 mb-1">Tanggal Mulai</label>
                <input
                  type="date"
                  required
                  value={newHoliday.start_date}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNewHoliday((h) => ({
                      ...h,
                      start_date: val,
                      end_date: h.end_date && h.end_date < val ? val : h.end_date,
                    }));
                  }}
                  className="nb-input"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[10px] font-black uppercase text-gray-500 mb-1">Tanggal Selesai</label>
                <input
                  type="date"
                  min={newHoliday.start_date || undefined}
                  value={newHoliday.end_date}
                  onChange={(e) => setNewHoliday((h) => ({ ...h, end_date: e.target.value }))}
                  className="nb-input"
                  title="Kosongkan jika hanya 1 hari"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-[10px] font-black uppercase text-gray-500 mb-1">Keterangan Libur</label>
                <input
                  type="text"
                  required
                  value={newHoliday.name}
                  onChange={(e) => setNewHoliday((h) => ({ ...h, name: e.target.value }))}
                  className="nb-input"
                  placeholder="Nama hari libur / kegiatan non-KBM"
                />
              </div>
              <button type="submit" className="nb-btn nb-btn-yellow justify-center sm:col-span-2">
                <Plus size={14} /> Tambah
              </button>
            </form>
            <div className="max-h-40 overflow-y-auto divide-y divide-black/10 border border-black/15 rounded-lg">
              {holidays.length === 0 ? (
                <div className="p-3 text-xs font-bold text-gray-400 text-center">Belum ada hari libur terdaftar.</div>
              ) : holidays.map((h) => (
                <div key={h.id} className="px-3 py-2 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-mono font-black mr-2">{h.date}</span>
                    <span className="font-bold">{h.name}</span>
                  </div>
                  <button type="button" onClick={() => removeHoliday(h.id)} className="text-rose-600 hover:text-rose-800 p-1">
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
