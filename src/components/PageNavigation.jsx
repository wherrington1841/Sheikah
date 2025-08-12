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
      console.log('Mobile detection:', mobile, 'Window width:', window.innerWidth);
    };
    
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Scroll active tab to center on mobile
  useEffect(() => {
    const shouldScroll = isMobile || isMobileDevice;
    console.log('Scroll effect triggered:', { activeTab, isMobile, isMobileDevice, shouldScroll });
    
    if (activeTabRef.current && navContainerRef.current && shouldScroll) {
      console.log('Attempting to scroll to center...');
      
      // Small delay to ensure DOM is ready
      setTimeout(() => {
        const container = navContainerRef.current;
        const activeButton = activeTabRef.current;
        
        if (!container || !activeButton) {
          console.log('Refs not available after delay');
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
        
        console.log('Scroll calculations:', {
          containerWidth,
          buttonWidth,
          buttonOffsetFromContainer,
          currentScrollLeft: container.scrollLeft,
          calculatedScrollLeft: scrollLeft
        });
        
        // Ensure we don't scroll beyond available content
        const maxScrollLeft = container.scrollWidth - containerWidth;
        let finalScrollLeft = Math.max(0, Math.min(scrollLeft, maxScrollLeft));
        
        // If we can't center perfectly, try to get as close as possible
        if (scrollLeft > maxScrollLeft) {
          // For rightmost tabs, scroll to show as much of the right side as possible
          finalScrollLeft = maxScrollLeft;
          console.log('Tab too far right, scrolling to maximum position');
        } else if (scrollLeft < 0) {
          // For leftmost tabs, scroll to show as much of the left side as possible
          finalScrollLeft = 0;
          console.log('Tab too far left, scrolling to beginning');
        }
        
        console.log('Final scroll position:', finalScrollLeft, 'Max scroll:', maxScrollLeft);
        
        container.scrollTo({
          left: finalScrollLeft,
          behavior: 'smooth'
        });
        
        // Verify scroll happened
        setTimeout(() => {
          console.log('Final scroll position:', container.scrollLeft);
        }, 300);
      }, 100);
    }
  }, [activeTab, isMobile, isMobileDevice]);

  return (
    <nav className="relative py-2 mb-2">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Desktop Navigation */}
        
        {/* Mobile Navigation */}
        <div ref={navContainerRef} className="flex sm:hidden overflow-x-auto scrollbar-hide">
          <div className="flex min-w-max overflow-x-clip">
            <div className="min-w-32 h-12 flex-shrink-0"></div>
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  ref={activeTab === tab.id ? activeTabRef : null}
                  onClick={() => onTabChange(tab.id)}
                  className={`flex-1 flex flex-col items-center text-xs font-medium rounded-full transition-all duration-300 backdrop cursor-pointer hover:scale-105 min-w-32 justify-center ${
                    activeTab === tab.id
                      ? 'from-sheikah-accent/20 to-sheikah-glow/20 text-sheikah-accent text-glow'
                      : 'text-sheikah-text/70 hover:text-sheikah-text'
                  }`}
                >
                  <Icon className={`w-5 h-5 mb-1 ${activeTab === tab.id ? 'animate-pulse-cyan' : ''}`} />
                  <span className="text-xs leading-none">{tab.name}</span>
                </button>
              );
            })}
            <div className="min-w-32 h-12 flex-shrink-0"></div>
          </div>
        </div>
      </div>
    </nav>
  )
}

export default PageNavigation
