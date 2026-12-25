import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  loadEgyptLocations,
  locationName,
  locationLabel,
  findLocationById,
  matchStoredLocation,
  OTHER_AREA,
  type EgyptLocationBundle,
} from '../data/egyptLocations';

export interface LocationSelection {
  governorateId: string;
  governorateName: string;
  centerId: string;
  centerName: string;
  /** Empty when the customer typed their own area. */
  areaId: string;
  areaName: string;
  areaIsCustom: boolean;
}

export const EMPTY_LOCATION: LocationSelection = {
  governorateId: '',
  governorateName: '',
  centerId: '',
  centerName: '',
  areaId: '',
  areaName: '',
  areaIsCustom: false,
};

interface LocationFieldsProps {
  value: LocationSelection;
  onChange: (value: LocationSelection) => void;
  fieldClassName?: string;
  labelClassName?: string;
  idPrefix?: string;
}

const DEFAULT_FIELD =
  'w-full bg-zinc-950 border border-zinc-800 p-3 rounded text-white focus:border-white outline-none transition-colors appearance-none';
const DEFAULT_LABEL = 'block text-xs text-zinc-500 uppercase mb-1';

const LocationFields: React.FC<LocationFieldsProps> = ({
  value,
  onChange,
  fieldClassName = DEFAULT_FIELD,
  labelClassName = DEFAULT_LABEL,
  idPrefix = 'loc',
}) => {
  const [bundle, setBundle] = useState<EgyptLocationBundle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const patched = useRef(false);

  useEffect(() => {
    let active = true;
    setError(null);
    loadEgyptLocations()
      .then((b) => {
        if (active) setBundle(b);
      })
      .catch((err: Error) => {
        if (active) setError(err.message || 'تعذر تحميل قائمة المحافظات.');
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  // Older orders only stored a free-text city. Once the data arrives, try to
  // map those names back onto dataset ids so the cascade pre-fills.
  useEffect(() => {
    if (!bundle || patched.current) return;
    patched.current = true;
    if (value.governorateId || !value.governorateName) return;
    const ids = matchStoredLocation(bundle, {
      governorateName: value.governorateName,
      centerName: value.centerName,
      areaName: value.areaName,
    });
    if (ids.governorateId) {
      const governorate = findLocationById(bundle, 'governorate', ids.governorateId);
      const center = findLocationById(bundle, 'center', ids.centerId);
      const area = findLocationById(bundle, 'area', ids.areaId);
      onChange({
        ...value,
        governorateId: ids.governorateId,
        governorateName: locationName(governorate) || value.governorateName,
        centerId: ids.centerId,
        centerName: locationName(center) || value.centerName,
        areaId: ids.areaId,
        areaName: locationName(area) || value.areaName,
        areaIsCustom: !ids.areaId,
      });
    }
  }, [bundle, value, onChange]);

  const centers = bundle && value.governorateId ? bundle.centersByGovernorate.get(value.governorateId) || [] : [];
  const areas = bundle && value.centerId ? bundle.areasByCenter.get(value.centerId) || [] : [];

  const selectGovernorate = useCallback(
    (governorateId: string) => {
      if (!bundle) return;
      const row = findLocationById(bundle, 'governorate', governorateId);
      onChange({
        ...EMPTY_LOCATION,
        governorateId,
        governorateName: locationName(row),
      });
    },
    [bundle, onChange]
  );

  const selectCenter = useCallback(
    (centerId: string) => {
      if (!bundle) return;
      const row = findLocationById(bundle, 'center', centerId);
      onChange({
        ...value,
        centerId,
        centerName: locationName(row),
        areaId: '',
        areaName: '',
        areaIsCustom: false,
      });
    },
    [bundle, value, onChange]
  );

  const selectArea = useCallback(
    (raw: string) => {
      if (!bundle) return;
      if (raw === OTHER_AREA) {
        onChange({ ...value, areaId: '', areaName: '', areaIsCustom: true });
        return;
      }
      const row = findLocationById(bundle, 'area', raw);
      onChange({
        ...value,
        areaId: raw,
        areaName: locationName(row),
        areaIsCustom: false,
      });
    },
    [bundle, value, onChange]
  );

  if (error) {
    return (
      <div className="col-span-2">
        <p className="text-[10px] text-red-400 mb-2">{error}</p>
        <button
          type="button"
          onClick={() => {
            patched.current = false;
            setAttempt((n) => n + 1);
          }}
          className="text-[10px] font-black uppercase tracking-widest underline"
        >
          إعادة المحاولة
        </button>
      </div>
    );
  }

  return (
    <>
      <div>
        <label className={labelClassName} htmlFor={`${idPrefix}-governorate`}>
          المحافظة
        </label>
        <select
          id={`${idPrefix}-governorate`}
          required
          dir="rtl"
          disabled={!bundle}
          value={value.governorateId}
          onChange={(e) => selectGovernorate(e.target.value)}
          className={fieldClassName}
        >
          <option value="" className="text-zinc-500">
            {bundle ? 'اختر المحافظة...' : 'جارٍ التحميل...'}
          </option>
          {bundle?.governorates.map((g) => (
            <option key={g.id} value={g.id} className="text-white bg-zinc-950">
              {locationLabel(g)}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className={labelClassName} htmlFor={`${idPrefix}-center`}>
          المدينة / المركز
          {!!value.governorateId && !centers.length && (
            <span className="normal-case text-zinc-600"> (لا يوجد)</span>
          )}
        </label>
        <select
          id={`${idPrefix}-center`}
          required={!!value.governorateId}
          dir="rtl"
          disabled={!value.governorateId || !centers.length}
          value={value.centerId}
          onChange={(e) => selectCenter(e.target.value)}
          className={fieldClassName}
        >
          <option value="" className="text-zinc-500">
            {value.governorateId ? 'اختر المدينة...' : 'اختر المحافظة أولاً'}
          </option>
          {centers.map((c) => (
            <option key={c.id} value={c.id} className="text-white bg-zinc-950">
              {locationLabel(c)}
            </option>
          ))}
        </select>
      </div>

      <div className="col-span-2">
        <label className={labelClassName} htmlFor={`${idPrefix}-area`}>
          المنطقة / القرية
          {!!value.centerId && <span className="normal-case text-zinc-600"> ({areas.length} متاحة)</span>}
        </label>
        <select
          id={`${idPrefix}-area`}
          required={!value.areaIsCustom}
          dir="rtl"
          disabled={!value.centerId || !areas.length}
          value={value.areaIsCustom ? OTHER_AREA : value.areaId}
          onChange={(e) => selectArea(e.target.value)}
          className={fieldClassName}
        >
          <option value="" className="text-zinc-500">
            {value.centerId ? 'اختر المنطقة...' : 'اختر المدينة أولاً'}
          </option>
          {areas.map((a) => (
            <option key={a.id} value={a.id} className="text-white bg-zinc-950">
              {locationLabel(a)}
            </option>
          ))}
          {!!areas.length && (
            <option value={OTHER_AREA} className="text-white bg-zinc-950">
              أخرى / غير مدرجة
            </option>
          )}
        </select>
        {value.areaIsCustom && (
          <input
            required
            type="text"
            dir="auto"
            value={value.areaName}
            onChange={(e) => onChange({ ...value, areaName: e.target.value })}
            placeholder="اكتب اسم المنطقة"
            className={`${fieldClassName} mt-2`}
          />
        )}
      </div>
    </>
  );
};

export default LocationFields;
