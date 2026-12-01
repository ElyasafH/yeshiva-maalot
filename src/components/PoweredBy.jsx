export default function PoweredBy({ className = "" }) {
  return (
    <div className={`flex items-center justify-center gap-1.5 text-xs text-brand-400 ${className}`}>
      <img src="/bedek-mark.png" alt="" className="h-4 w-4 object-contain" />
      <span>מופעל על ידי בדק הבית</span>
    </div>
  );
}
