import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

function PageNavigation({ 
  tabs, 
  activeTab, 
  onTabChange, 
  canScrollLeft, 
  canScrollRight, 
  onScrollLeft, 
  onScrollRight,
  isMobile = false 
}) {
  const activeTabRef = useRef(null);
  const navContainerRef = useRef(null);
  const [isMobileDevice, setIsMobileDevice] = useState(false);

  // Detect mobile device
  useEffect(() => {
    const checkMobile = () => {
      const mobile = window.innerWidth < 640; // sm breakpoint
      setIsMobileDevice(mobile);
    };
    
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Scroll active tab to center on mobile
  useEffect(() => {
    const shouldScroll = isMobile || isMobileDevice;
    
    if (activeTabRef.current && navContainerRef.current && shouldScroll) {
      
      // Small delay to ensure DOM is ready
      setTimeout(() => {
        const container = navContainerRef.current;
        const activeButton = activeTabRef.current;
        
        if (!container || !activeButton) {
          return;
        }
        
        // Calculate the scroll position to center the active tab
        const containerWidth = container.offsetWidth;
        const buttonWidth = activeButton.offsetWidth;
        
        // Get the button's position relative to the scrollable container
        const containerRect = container.getBoundingClientRect();
        const buttonRect = activeButton.getBoundingClientRect();
        
        // Calculate how far the button is from the left edge of the container
        const buttonOffsetFromContainer = buttonRect.left - containerRect.left;
        
        // Calculate the scroll position needed to center the button
        const scrollLeft = container.scrollLeft + buttonOffsetFromContainer - (containerWidth / 2) + (buttonWidth / 2);
        
        // Ensure we don't scroll beyond available content
        const maxScrollLeft = container.scrollWidth - containerWidth;
        let finalScrollLeft = Math.max(0, Math.min(scrollLeft, maxScrollLeft));
        
        // If we can't center perfectly, try to get as close as possible
        if (scrollLeft > maxScrollLeft) {
          // For rightmost tabs, scroll to show as much of the right side as possible
          finalScrollLeft = maxScrollLeft;
        } else if (scrollLeft < 0) {
          // For leftmost tabs, scroll to show as much of the left side as possible
          finalScrollLeft = 0;
        }
        
        
        container.scrollTo({
          left: finalScrollLeft,
          behavior: 'smooth'
        });
        
        // Verify scroll happened
        setTimeout(() => {
        }, 300);
      }, 100);
    }
  }, [activeTab, isMobile, isMobileDevice]);

  return (
    <nav className="relative py-1">
      <div className="max-w-7xl mx-auto px-2 sm:px-6 lg:px-8">
        {/* Desktop Navigation */}
        <div className="hidden sm:flex items-center justify-center gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onTabChange(tab.id)}
                className={`flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.name}</span>
              </button>
            );
          })}
        </div>

        {/* Mobile Navigation */}
        <div ref={navContainerRef} className="flex sm:hidden overflow-x-auto scrollbar-hide py-1">
          <div className="flex space-x-1 mx-auto">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={activeTab === tab.id ? activeTabRef : null}
                  onClick={() => onTabChange(tab.id)}
                  className={`flex flex-col items-center px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4 mb-0.5" />
                  <span className="text-[11px] leading-tight">{tab.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </nav>
  )
}

export default PageNavigation
