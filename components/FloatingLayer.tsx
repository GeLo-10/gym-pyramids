import React, { useEffect, useState } from 'react';
import { FloatingDecoration } from '../types';
import { X } from 'lucide-react';

interface FloatingLayerProps {
    decorations: FloatingDecoration[];
}

const FloatingLayer: React.FC<FloatingLayerProps> = ({ decorations }) => {
    const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());

    const isVisible = (dec: FloatingDecoration) => {
        if (!dec.is_enabled) return false;
        if (hiddenIds.has(dec.id)) return false;

        const now = new Date();
        if (dec.start_date && new Date(dec.start_date) > now) return false;
        if (dec.end_date && new Date(dec.end_date) < now) return false;

        return true;
    };

    const getPositionStyles = (dec: FloatingDecoration): React.CSSProperties => {
        const styles: React.CSSProperties = {
            position: 'fixed',
            zIndex: dec.z_index,
            width: `${dec.size}px`,
            height: 'auto',
            pointerEvents: dec.click_url ? 'auto' : 'none',
            transition: 'all 0.5s cubic-bezier(0.4, 0, 0.2, 1)'
        };

        if (dec.position === 'top-left') {
            styles.top = `${dec.offset_y}%`;
            styles.left = `${dec.offset_x}%`;
        } else if (dec.position === 'top-right') {
            styles.top = `${dec.offset_y}%`;
            styles.right = `${dec.offset_x}%`;
        } else {
            // Custom fallback or absolute center
            styles.top = '50%';
            styles.left = '50%';
            styles.transform = 'translate(-50%, -50%)';
        }

        return styles;
    };

    const handleClose = (e: React.MouseEvent, id: string) => {
        e.preventDefault();
        e.stopPropagation();
        setHiddenIds(prev => new Set([...prev, id]));
    };

    return (
        <div className="fixed inset-0 pointer-events-none z-[999]">
            {decorations.filter(isVisible).map(dec => (
                <div
                    key={dec.id}
                    style={getPositionStyles(dec)}
                    className="group"
                >
                    <div
                        className="relative"
                        style={{
                            animation: dec.animation_enabled
                                ? `${dec.animation_direction} ${dec.animation_speed}s infinite ease-in-out`
                                : 'none'
                        }}
                    >
                        <a
                            href={dec.click_url || '#'}
                            onClick={(e) => !dec.click_url && e.preventDefault()}
                            className="block"
                        >
                            <img
                                src={dec.image_url}
                                className="w-full h-auto drop-shadow-[0_10px_30px_rgba(0,0,0,0.5)]"
                                alt=""
                            />
                        </a>

                        <button
                            onClick={(e) => handleClose(e, dec.id)}
                            className="absolute -top-4 -right-4 p-1 bg-black/50 border border-white/10 rounded-full text-white/40 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity pointer-events-auto"
                        >
                            <X size={12} />
                        </button>
                    </div>

                    {dec.animation_enabled && (
                        <style>{`
                            @keyframes swing {
                                0%, 100% { transform: translateY(0) rotate(0deg); }
                                50% { transform: translateY(-${dec.movement_distance}px) rotate(5deg); }
                            }
                            @keyframes left-to-right {
                                0%, 100% { transform: translateX(0); }
                                50% { transform: translateX(${dec.movement_distance}px); }
                            }
                            @keyframes right-to-left {
                                0%, 100% { transform: translateX(0); }
                                50% { transform: translateX(-${dec.movement_distance}px); }
                            }
                        `}</style>
                    )}
                </div>
            ))}
        </div>
    );
};

export default FloatingLayer;
