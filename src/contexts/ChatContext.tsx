import { createContext, useContext, useState, ReactNode } from 'react';

interface ChatContextType {
  isChatVisible: boolean;
  toggleChat: () => void;
  setChatVisible: (visible: boolean) => void;
  sendAIMessage?: (message: string) => void;
  setSendAIMessage?: (fn: ((message: string) => void) | undefined) => void;
}

const ChatContext = createContext<ChatContextType | undefined>(undefined);

export const useChat = () => {
  const context = useContext(ChatContext);
  if (context === undefined) {
    throw new Error('useChat must be used within a ChatProvider');
  }
  return context;
};

interface ChatProviderProps {
  children: ReactNode;
}

export const ChatProvider = ({ children }: ChatProviderProps) => {
  const [isChatVisible, setIsChatVisible] = useState(false);
  const [sendAIMessageFn, setSendAIMessageFn] = useState<((message: string) => void) | undefined>(undefined);

  const toggleChat = () => {
    setIsChatVisible((prev) => !prev);
  };

  const setChatVisible = (visible: boolean) => {
    setIsChatVisible(visible);
  };

  return (
    <ChatContext.Provider value={{ 
      isChatVisible, 
      toggleChat, 
      setChatVisible,
      sendAIMessage: sendAIMessageFn,
      setSendAIMessage: setSendAIMessageFn,
    }}>
      {children}
    </ChatContext.Provider>
  );
};

















