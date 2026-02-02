'use client';

import { useState, useRef, useEffect } from 'react';
import { MessageCircle, X, Send, Loader2, Plus, History, MessageSquare, Trash2 } from 'lucide-react';

type Message = {
    role: 'user' | 'assistant';
    content: string;
    sources?: { title: string; url: string }[];
};

type Conversation = {
    id: string;
    title: string;
    messages: Message[];
    createdAt: number;
};

export function ChatBubble() {
    const [isOpen, setIsOpen] = useState(false);
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [currentId, setCurrentId] = useState<string | null>(null);
    const [messages, setMessages] = useState<Message[]>([]);
    const [inputValue, setInputValue] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [showHistory, setShowHistory] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    // Load conversations from local storage on mount
    useEffect(() => {
        const saved = localStorage.getItem('chat_conversations');
        if (saved) {
            try {
                const parsed = JSON.parse(saved);
                setConversations(parsed);
            } catch (e) {
                console.error('Failed to parse conversations', e);
            }
        }
    }, []);

    // Save specific conversation when messages change
    useEffect(() => {
        if (!currentId && messages.length === 0) return;

        if (currentId) {
            setConversations((prev) => {
                const updated = prev.map((c) =>
                    c.id === currentId
                        ? { ...c, messages, title: messages[0]?.content.slice(0, 30) || 'New Chat' }
                        : c
                );
                localStorage.setItem('chat_conversations', JSON.stringify(updated));
                return updated;
            });
        }
    }, [messages, currentId]);

    const toggleChat = () => setIsOpen(!isOpen);

    const startNewChat = () => {
        const newId = Date.now().toString();
        const newConversation: Conversation = {
            id: newId,
            title: 'New Chat',
            messages: [],
            createdAt: Date.now(),
        };
        setCurrentId(newId);
        setMessages([]);
        setConversations((prev) => {
            const updated = [newConversation, ...prev];
            localStorage.setItem('chat_conversations', JSON.stringify(updated));
            return updated;
        });
        setShowHistory(false);
    };

    const loadConversation = (id: string) => {
        const conv = conversations.find((c) => c.id === id);
        if (conv) {
            setCurrentId(conv.id);
            setMessages(conv.messages);
            setShowHistory(false);
        }
    };

    const deleteConversation = (e: React.MouseEvent, id: string) => {
        e.stopPropagation();
        setConversations((prev) => {
            const updated = prev.filter((c) => c.id !== id);
            localStorage.setItem('chat_conversations', JSON.stringify(updated));
            return updated;
        });
        if (currentId === id) {
            setCurrentId(null);
            setMessages([]);
        }
    };

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    useEffect(() => {
        if (!showHistory) {
            scrollToBottom();
        }
    }, [messages, showHistory]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!inputValue.trim() || isLoading) return;

        // Check if we need to initialize a conversation on the fly
        if (!currentId) {
            const activeId = Date.now().toString();
            const newConversation: Conversation = {
                id: activeId,
                title: inputValue.slice(0, 30),
                messages: [],
                createdAt: Date.now(),
            };
            setCurrentId(activeId);
            setConversations(prev => {
                const updated = [newConversation, ...prev];
                localStorage.setItem('chat_conversations', JSON.stringify(updated));
                return updated;
            });

            // Use a temp variable for the API call context since state update is async
            // Effectively we proceed assuming the conversation is created
        }

        // Set conversation ID temporarily for the request if it was just created
        // React state updates might lag, but useEffect handles the actual saving

        const userMessage: Message = { role: 'user', content: inputValue };
        setMessages((prev) => [...prev, userMessage]);
        setInputValue('');
        setIsLoading(true);

        try {
            const response = await fetch('/api/chat', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ question: userMessage.content }),
            });

            if (!response.ok) {
                throw new Error('Failed to fetch response');
            }

            const data = await response.json();
            const assistantMessage: Message = {
                role: 'assistant',
                content: data.answer,
                sources: data.sources,
            };

            setMessages((prev) => [...prev, assistantMessage]);
        } catch (error) {
            console.error('Chat error:', error);
            setMessages((prev) => [
                ...prev,
                { role: 'assistant', content: 'Sorry, something went wrong. Please try again.' },
            ]);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <>
            {/* Floating Action Button */}
            <button
                onClick={toggleChat}
                className="fixed bottom-4 right-4 z-50 p-4 rounded-full bg-primary text-primary-foreground shadow-lg hover:bg-primary/90 transition-all duration-200"
                aria-label="Toggle chat"
            >
                {isOpen ? <X className="w-6 h-6" /> : <MessageCircle className="w-6 h-6" />}
            </button>

            {/* Chat Window */}
            {isOpen && (
                <div className="fixed bottom-20 right-4 z-50 w-[350px] md:w-[400px] h-[500px] bg-white dark:bg-zinc-950 border border-border rounded-lg shadow-xl flex flex-col overflow-hidden">
                    {/* Header */}
                    <div className="p-4 border-b border-border bg-muted flex justify-between items-center">
                        <div className="flex items-center gap-2">
                            {showHistory ? (
                                <h3 className="font-semibold text-foreground">History</h3>
                            ) : (
                                <button
                                    onClick={() => setShowHistory(true)}
                                    className="p-1 -ml-1 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground"
                                    title="View History"
                                >
                                    <History className="w-5 h-5" />
                                </button>
                            )}
                            {!showHistory && <h3 className="font-semibold text-foreground">Assistant</h3>}
                        </div>
                        <div className="flex items-center gap-1">
                            <button
                                onClick={startNewChat}
                                className="p-1 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground"
                                title="New Chat"
                            >
                                <Plus className="w-5 h-5" />
                            </button>
                            <button onClick={toggleChat} className="p-1 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                    </div>

                    {/* Content Area */}
                    <div className="flex-1 overflow-y-auto bg-background relative">
                        {showHistory ? (
                            <div className="p-2 space-y-1">
                                {conversations.length === 0 ? (
                                    <div className="text-center text-muted-foreground text-sm mt-10">
                                        No history yet. Start a new chat!
                                    </div>
                                ) : (
                                    conversations.map((conv) => (
                                        <div
                                            key={conv.id}
                                            onClick={() => loadConversation(conv.id)}
                                            className={`p-3 rounded-md flex justify-between items-center cursor-pointer group ${currentId === conv.id ? 'bg-secondary' : 'hover:bg-muted'}`}
                                        >
                                            <div className="flex items-center gap-3 overflow-hidden">
                                                <MessageSquare className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                                                <div className="flex flex-col overflow-hidden">
                                                    <span className="text-sm font-medium truncate text-foreground">{conv.title}</span>
                                                    <span className="text-xs text-muted-foreground">{new Date(conv.createdAt).toLocaleDateString()}</span>
                                                </div>
                                            </div>
                                            <button
                                                onClick={(e) => deleteConversation(e, conv.id)}
                                                className="opacity-0 group-hover:opacity-100 p-1 text-muted-foreground hover:text-destructive transition-opacity"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    ))
                                )}
                            </div>
                        ) : (
                            <div className="p-4 space-y-4 min-h-full">
                                {messages.length === 0 && (
                                    <div className="text-center text-muted-foreground text-sm mt-10">
                                        <p>Hi! I can help you answer questions about the documentation.</p>
                                    </div>
                                )}
                                {messages.map((msg, index) => (
                                    <div
                                        key={index}
                                        className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'
                                            }`}
                                    >
                                        <div
                                            className={`max-w-[85%] rounded-lg p-3 text-sm ${msg.role === 'user'
                                                ? 'bg-primary text-primary-foreground'
                                                : 'bg-muted text-foreground'
                                                }`}
                                        >
                                            <p className="whitespace-pre-wrap">{msg.content}</p>
                                        </div>
                                        {msg.sources && msg.sources.length > 0 && (
                                            <div className="mt-2 text-xs text-muted-foreground w-full pl-1">
                                                <p className="font-semibold mb-1">Sources:</p>
                                                <ul className="list-disc pl-4 space-y-1">
                                                    {msg.sources.map((source, idx) => (
                                                        <li key={idx}>
                                                            <a
                                                                href={source.url}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="hover:underline text-primary"
                                                            >
                                                                {source.title || 'Untitled'}
                                                            </a>
                                                        </li>
                                                    ))}
                                                </ul>
                                            </div>
                                        )}
                                    </div>
                                ))}
                                {isLoading && (
                                    <div className="flex justify-start">
                                        <div className="bg-muted rounded-lg p-3">
                                            <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                                        </div>
                                    </div>
                                )}
                                <div ref={messagesEndRef} />
                            </div>
                        )}
                    </div>

                    {/* Input - Only show if not in history view */}
                    {!showHistory && (
                        <form onSubmit={handleSubmit} className="p-4 border-t border-border bg-background">
                            <div className="flex gap-2">
                                <input
                                    type="text"
                                    value={inputValue}
                                    onChange={(e) => setInputValue(e.target.value)}
                                    placeholder="Ask a question..."
                                    className="flex-1 px-3 py-2 text-sm rounded-md border border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent"
                                />
                                <button
                                    type="submit"
                                    disabled={isLoading || !inputValue.trim()}
                                    className="p-2 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    <Send className="w-4 h-4" />
                                </button>
                            </div>
                        </form>
                    )}
                </div>
            )}
        </>
    );
}
