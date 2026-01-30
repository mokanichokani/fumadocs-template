'use client';

import { useState } from 'react';
import { cn } from '@/lib/cn';
import { buttonVariants } from 'fumadocs-ui/components/ui/button';

type Message = {
  role: 'user' | 'assistant';
  content: string;
};

type ChatWidgetProps = {
  label?: string;
  buttonClassName?: string;
};

export function ChatWidget({ label = 'Ask AI', buttonClassName }: ChatWidgetProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const sendMessage = async () => {
    const question = input.trim();
    if (!question || isLoading) return;

    const nextMessages: Message[] = [...messages, { role: 'user', content: question }];
    setMessages(nextMessages);
    setInput('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: nextMessages, question }),
      });

      const data = (await response.json()) as { answer?: string };
      const answer = data.answer ?? 'No answer returned.';
      setMessages((prev) => [...prev, { role: 'assistant', content: answer }]);
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: 'Failed to reach the assistant.' },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative">
      <button
        className={cn(
          buttonVariants({
            color: 'secondary',
            size: 'sm',
            className: cn('gap-2', buttonClassName),
          }),
        )}
        onClick={() => setIsOpen((value) => !value)}
        type="button"
      >
        {label}
      </button>

      {isOpen ? (
        <div className="absolute right-0 mt-2 w-80 rounded-md border bg-background shadow-lg">
          <div className="max-h-60 overflow-y-auto p-3 text-sm">
            {messages.length === 0 ? (
              <p className="text-fd-muted-foreground">Ask a question about this documentation.</p>
            ) : (
              messages.map((message, index) => (
                <div key={index} className="mb-3">
                  <div className="text-xs uppercase text-fd-muted-foreground">
                    {message.role}
                  </div>
                  <div className="mt-1 whitespace-pre-wrap">{message.content}</div>
                </div>
              ))
            )}
          </div>
          <div className="border-t p-3">
            <textarea
              className="w-full resize-none rounded-md border bg-transparent p-2 text-sm"
              rows={3}
              placeholder="Ask a question..."
              value={input}
              onChange={(event) => setInput(event.target.value)}
            />
            <button
              className={cn(
                buttonVariants({
                  color: 'primary',
                  size: 'sm',
                  className: 'mt-2 w-full',
                }),
              )}
              onClick={sendMessage}
              type="button"
              disabled={isLoading}
            >
              {isLoading ? 'Thinking…' : 'Send'}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
