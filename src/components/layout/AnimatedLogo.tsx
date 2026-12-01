// Компонент анимированного логотипа LifeKPI

interface AnimatedLogoProps {
  size?: number; // размер логотипа (по умолчанию 96)
  isDark?: boolean; // темная тема (опционально, если не передано - определяется через CSS класс dark)
}

export function AnimatedLogo({ size = 96, isDark }: AnimatedLogoProps) {
  // Если isDark не передан, используем CSS классы для определения темы
  // В светлой теме галочка будет черной (text-gray-900), в темной - белой (text-white)
  return (
    <div className="text-center">
      <svg
        width={size}
        height={size}
        viewBox="0 0 71 69"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="mx-auto"
      >
        {/* Красная часть - появляется первой */}
        <path
          d="M25.4544 67.0789C17.2969 64.7885 10.2656 59.7169 5.65311 52.7966C1.04064 45.8762 -0.842889 37.5724 0.348845 29.4118C1.54058 21.2513 5.72746 13.7825 12.1397 8.3789C18.5519 2.97525 26.7584 -6.29798e-05 35.2503 9.98853e-10L35.2501 16.7781C30.9227 16.7781 26.7406 18.2943 23.473 21.048C20.2053 23.8017 18.0717 27.6078 17.4643 31.7664C16.857 35.9251 17.8169 40.1567 20.1674 43.6833C22.5179 47.2099 26.1011 49.7944 30.2581 50.9616L25.4544 67.0789Z"
          fill="#FF7474"
          className="animate-pulse"
          style={{ 
            animationDelay: '0s',
            animationDuration: '2s'
          }}
        />
        
        {/* Синяя часть - появляется второй */}
        <path
          d="M57.7398 7.86801C63.976 12.8831 68.2429 19.8294 69.8228 27.539C71.4026 35.2485 70.1992 43.2509 66.4148 50.2004C62.6305 57.15 56.496 62.6228 49.043 65.6986C41.59 68.7743 33.2731 69.2654 25.4909 67.0891L30.2719 50.9832C34.2416 52.0933 38.484 51.8428 42.2858 50.2739C46.0875 48.7049 49.2167 45.9132 51.1471 42.3683C53.0775 38.8233 53.6914 34.7413 52.8855 30.8087C52.0796 26.8761 49.9031 23.3328 46.722 20.7746L57.7398 7.86801Z"
          fill="#4D8EF6"
          className="animate-pulse"
          style={{ 
            animationDelay: '0.5s',
            animationDuration: '2s'
          }}
        />
        
        {/* Зеленая часть - появляется третьей */}
        <path
          d="M35.25 0C43.4596 9.50189e-08 51.4117 2.78118 57.7344 7.86368L46.7189 20.7728C43.4938 18.1803 39.4376 16.7617 35.25 16.7617V0Z"
          fill="#50D280"
          className="animate-pulse"
          style={{ 
            animationDelay: '1s',
            animationDuration: '2s'
          }}
        />
        
        {/* Галочка - появляется последней */}
        <path
          d="M42.2501 28.4669L31.0633 39.4669L27.2501 35.7173"
          stroke="currentColor"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
          className={`animate-pulse ${isDark === undefined ? 'text-gray-900 dark:text-white' : isDark ? 'text-white' : 'text-gray-900'}`}
          style={{ 
            animationDelay: '1.5s',
            animationDuration: '2s'
          }}
        />
      </svg>
    </div>
  );
}



