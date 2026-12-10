import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react';

export type ThemeMode = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'hazardai_theme';

interface ThemeContextValue {
  theme: ThemeMode;
  isLight: boolean;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'dark';
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'dark';
}

function applyThemeToDocument(mode: ThemeMode) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', mode);
  root.style.colorScheme = mode;
  if (mode === 'light') {
    root.classList.add('light');
    root.classList.remove('dark');
  } else {
    root.classList.add('dark');
    root.classList.remove('light');
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const initial = getInitialTheme();
    applyThemeToDocument(initial);
    return initial;
  });

  useEffect(() => {
    applyThemeToDocument(theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors
    }
  }, [theme]);

  const setTheme = useCallback((mode: ThemeMode) => {
    setThemeState(mode);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isLight: theme === 'light',
        setTheme,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside a ThemeProvider');
  }
  return ctx;
}

export function useChartTheme() {
  const { isLight } = useTheme();
  if (isLight) {
    return {
      gridStroke: '#DCE4EE',
      axisStroke: '#64748B',
      tooltipStyle: {
        backgroundColor: '#FFFFFF',
        border: '1px solid #DCE4EE',
        borderRadius: '0.75rem',
        color: '#172033',
        boxShadow: '0 8px 24px rgba(15, 23, 42, 0.08)',
        fontSize: '12px',
      },
      tooltipLabelStyle: { color: '#172033', fontWeight: 600 },
      tooltipItemStyle: { color: '#172033' },
      legendStyle: { color: '#172033', fontSize: '12px' },
      barPrimary: '#2563EB',
      barSecondary: '#0F766E',
      barPurple: '#4F46E5',
    };
  }
  return {
    gridStroke: '#334155',
    axisStroke: '#94a3b8',
    tooltipStyle: {
      backgroundColor: '#0f172a',
      border: '1px solid #334155',
      borderRadius: '0.75rem',
      color: '#f1f5f9',
      fontSize: '12px',
    },
    tooltipLabelStyle: { color: '#f1f5f9', fontWeight: 600 },
    tooltipItemStyle: { color: '#e2e8f0' },
    legendStyle: { color: '#cbd5e1', fontSize: '12px' },
    barPrimary: '#3b82f6',
    barSecondary: '#06b6d4',
    barPurple: '#8b5cf6',
  };
}
