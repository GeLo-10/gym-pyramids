import React, { useEffect, useRef, useState } from 'react';

interface DraftNumberProps {
    /** The real value from the product. Only shown while the field is idle. */
    value: number;
    /** Called once, when the admin finishes typing. */
    onCommit: (n: number) => void;
    /** Keep this out while the admin is typing so the box does not fight them. */
    format?: (n: number) => string;
    placeholder?: string;
    min?: number;
    max?: number;
    step?: number | 'any';
    title?: string;
    className?: string;
    /** Fired before committing, so the parent can re-read the draft. */
    inputRef?: React.Ref<HTMLInputElement>;
}

/**
 * A number box that behaves the way typing actually works.
 *
 * The old version showed a value that was recalculated from the saved product,
 * so a partly typed number could snap to a different one the moment a digit
 * landed, and every keystroke rewrote the whole products table. This keeps the
 * text the admin typed until they are finished, then saves once on blur or
 * Enter. Escape puts the old value back.
 */
const DraftNumber: React.FC<DraftNumberProps> = ({
    value,
    onCommit,
    format,
    placeholder,
    min,
    max,
    step = 'any',
    title,
    className,
    inputRef,
}) => {
    const [text, setText] = useState<string>(() =>
        format ? format(value) : value > 0 ? String(value) : ''
    );
    const focused = useRef(false);

    // While the admin is typing, their text is the truth. When the field is
    // idle, follow the saved value so anything that changes it elsewhere shows
    // up here.
    useEffect(() => {
        if (focused.current) return;
        setText(format ? format(value) : value > 0 ? String(value) : '');
    }, [value, format]);

    const commit = () => {
        focused.current = false;
        const n = parseFloat(text);
        if (isNaN(n)) {
            setText(format ? format(value) : value > 0 ? String(value) : '');
            return;
        }
        let clamped = n;
        if (typeof min === 'number') clamped = Math.max(min, clamped);
        if (typeof max === 'number') clamped = Math.min(max, clamped);
        // -1 is the sign for a number nobody has typed yet, not a real value.
        if (clamped === n) onCommit(n);
        else {
            setText(String(clamped));
            onCommit(clamped);
        }
    };

    return (
        <input
            ref={inputRef}
            type="number"
            inputMode="decimal"
            min={min}
            max={max}
            step={step}
            title={title}
            placeholder={placeholder}
            value={text}
            onFocus={() => { focused.current = true; }}
            onChange={(e) => setText(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    (e.currentTarget as HTMLInputElement).blur();
                } else if (e.key === 'Escape') {
                    // Put back what is saved and step away without saving.
                    e.preventDefault();
                    focused.current = false;
                    setText(format ? format(value) : value > 0 ? String(value) : '');
                    (e.currentTarget as HTMLInputElement).blur();
                }
            }}
            className={className}
        />
    );
};

export default DraftNumber;