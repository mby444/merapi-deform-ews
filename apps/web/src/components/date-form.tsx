export function DateForm({ date, extra }: { date: string; extra?: Record<string, string> }) {
  return (
    <form method="get" className="flex items-end gap-2 text-sm">
      {Object.entries(extra ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <label className="flex flex-col gap-1">
        <span className="text-slate-500">Tanggal data (t)</span>
        <input
          key={date}
          type="date"
          name="tanggal"
          defaultValue={date}
          required
          className="rounded border border-slate-300 bg-white px-2 py-1"
        />
      </label>
      <button type="submit" className="rounded border border-slate-300 bg-white px-3 py-1.5 hover:bg-slate-100">
        Tampilkan
      </button>
    </form>
  );
}
