import { createContext, useContext } from 'react';

const TabsContext = createContext({
  activeTab: '',
  setActiveTab: () => {},
});

export function Tabs({ value, onValueChange, children, className = '' }) {
  return (
    <TabsContext.Provider value={{ activeTab: value, setActiveTab: onValueChange }}>
      <div className={`w-full ${className}`}>{children}</div>
    </TabsContext.Provider>
  );
}

export function TabList({ children, className = '' }) {
  return (
    <div
      className={`flex items-center gap-1 overflow-x-auto border-b border-[var(--border-color)] pb-px ${className}`}
      role="tablist"
    >
      {children}
    </div>
  );
}

export function TabTrigger({ value, children, className = '' }) {
  const { activeTab, setActiveTab } = useContext(TabsContext);
  const isActive = activeTab === value;

  return (
    <button
      type="button"
      role="tab"
      aria-selected={isActive}
      onClick={() => setActiveTab(value)}
      className={`px-3.5 py-2 text-[13px] font-medium whitespace-nowrap transition-colors border-b-2 -mb-px flex items-center gap-2 ${
        isActive
          ? 'border-[var(--accent-primary)] text-[var(--accent-primary)] font-semibold'
          : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function TabContent({ value, children, className = '' }) {
  const { activeTab } = useContext(TabsContext);
  if (activeTab !== value) return null;

  return <div className={`pt-4 ${className}`}>{children}</div>;
}

export default Tabs;
