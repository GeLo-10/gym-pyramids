import React from 'react';
import { FloatingDecoration } from '../types';

interface SeasonalDecorationsProps {
    decorations: FloatingDecoration[];
}

const SeasonalDecorations: React.FC<SeasonalDecorationsProps> = ({ decorations }) => {
    return (
        <div className="fixed inset-0 pointer-events-none z-[100] overflow-hidden">
            {decorations.filter(d => d.is_enabled).map((dec) => (
                <div
                    key={dec.id}
                    className="absolute transition-all duration-1000"
                    style={{
                        left: `${dec.offset_x}%`,
                        top: `${dec.offset_y}%`,
                        width: `${dec.size}px`,
                        height: `${dec.size}px`,
                        zIndex: dec.z_index,
                        animation: dec.animation_enabled ? `${dec.animation_direction === 'up' ? 'float-up' : 'float-side'} ${10 / dec.animation_speed}s ease-in-out infinite alternate` : 'none'
                    }}
                >
                    <img
                        src={dec.image_url}
                        alt="Decoration"
                        className="w-full h-full object-contain drop-shadow-2xl opacity-80"
                    />
                </div>
            ))}

            <style dangerouslySetInnerHTML={{
                __html: `
                @keyframes float-up {
                    0% { transform: translateY(0) rotate(0deg); }
                    100% { transform: translateY(-20px) rotate(5deg); }
                }
                @keyframes float-side {
                    0% { transform: translateX(0) scale(1); }
                    100% { transform: translateX(20px) scale(1.05); }
                }
            `}} />
        </div>
    );
};

export default SeasonalDecorations;
