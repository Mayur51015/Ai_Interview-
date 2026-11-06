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
      className={`flex items-center gap-1 border-b border-surface-200 dark:border-surface-800 pb-px ${className}`}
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
      className={`px-4 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px flex items-center gap-2 ${
        isActive
          ? 'border-primary-600 text-primary-600 dark:border-primary-400 dark:text-primary-400'
          : 'border-transparent text-surface-500 hover:text-surface-800 dark:hover:text-surface-200 hover:border-surface-300 dark:hover:border-surface-700'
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
