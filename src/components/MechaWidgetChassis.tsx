import React from 'react';
import { AppTheme } from '../../UI';
import { MechaAccent } from './MechaTransformCard';

interface MechaWidgetChassisProps {
    theme: AppTheme;
    accent?: MechaAccent;
    isMinimized?: boolean;
    assemblyIndex?: number;
    assemblyKey?: number;
    children: React.ReactNode;
}

export const MechaWidgetChassis: React.FC<MechaWidgetChassisProps> = React.memo(({
    theme,
    children
}) => {
    const isDark = theme === 'DARK' || theme === 'ROYAL' || theme === 'LUXURY';

    return (
        <div className="w-full min-w-0">
            <div
                className={`rounded-2xl border transition-colors duration-150 ${
                    theme === 'ROYAL'
                        ? 'border-[#D4AF37]/25'
                        : theme === 'LUXURY'
                            ? 'border-amber-500/25'
                            : isDark
                                ? 'border-slate-800'
                                : 'border-slate-200 shadow-xs'
                }`}
            >
                <div className="w-full min-w-0 rounded-[inherit]">
                    {children}
                </div>
            </div>
        </div>
    );
});

export default MechaWidgetChassis;
