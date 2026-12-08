import { ImagePlus, Trash2 } from 'lucide-react';
import { ChangeEvent, useId } from 'react';

interface ImageDropzoneProps {
  imageUrl?: string;
  fallbackText?: string;
  title?: string;
  subtitle?: string;
  disabled?: boolean;
  onFileSelect: (file: File) => void;
  onRemove?: () => void;
}

export function ImageDropzone({
  imageUrl,
  fallbackText = 'IMG',
  title = 'Click to upload profile photo',
  subtitle = 'PNG, JPG or WebP',
  disabled = false,
  onFileSelect,
  onRemove,
}: ImageDropzoneProps) {
  const inputId = useId();

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) onFileSelect(file);
  };

  return (
    <div className="space-y-3">
      <label
        htmlFor={inputId}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 px-6 py-6 text-center transition-colors hover:border-teal-400 hover:bg-teal-50/30 ${
          disabled ? 'pointer-events-none opacity-60' : ''
        }`}
      >
        <input
          id={inputId}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={handleChange}
          disabled={disabled}
        />

        {imageUrl ? (
          <div className="flex flex-col items-center gap-2">
            <div className="h-16 w-16 overflow-hidden rounded-full border-2 border-teal-200 bg-white shadow-sm">
              <img src={imageUrl} alt="Preview" className="h-full w-full object-cover" />
            </div>
            <p className="text-sm font-semibold text-slate-700">{title}</p>
            <p className="text-xs font-medium text-teal-600">{subtitle}</p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1.5">
            <div className="mb-1 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <ImagePlus className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-slate-600">{title}</p>
            <p className="text-xs font-medium text-teal-600">{subtitle}</p>
          </div>
        )}
      </label>

      {imageUrl && onRemove && (
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 overflow-hidden rounded-full bg-teal-600 text-[11px] font-bold text-white">
              <img src={imageUrl} alt={fallbackText} className="h-full w-full object-cover" />
            </div>
            <span className="text-xs font-medium text-slate-600">Profile photo selected</span>
          </div>
          <button
            type="button"
            onClick={onRemove}
            disabled={disabled}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Remove
          </button>
        </div>
      )}
    </div>
  );
}
