import React, { useState, useRef, useEffect } from 'react';
import { chatWithBot } from '../services/geminiService';
import { ChatIcon, RobotIcon } from '../components/icons/Icons';
import { GroundingChunk } from "@google/genai";
import { saveState, loadState } from '../services/configService';
import logService from '../services/logService';

interface Message {
    role: 'user' | 'model';
    text: string;
    sources?: GroundingChunk[];
}

const ChatView: React.FC = () => {
    const [messages, setMessages] = useState<Message[]>(() => loadState('chatMessages', []));
    const [input, setInput] = useState<string>('');
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };

    useEffect(scrollToBottom, [messages]);
    
    // Persist messages to localStorage whenever they change
    useEffect(() => {
        saveState('chatMessages', messages);
    }, [messages]);

    const handleSend = async () => {
        if (!input.trim()) return;

        const userMessage: Message = { role: 'user', text: input };
        logService.add('INFO', `User sent chat message: "${input}"`);
        setMessages(prev => [...prev, userMessage]);
        setInput('');
        setIsLoading(true);

        try {
            const { text, sources } = await chatWithBot(input);
            const modelMessage: Message = { role: 'model', text, sources };
            setMessages(prev => [...prev, modelMessage]);
        } catch (error) {
            console.error("Error chatting with bot:", error);
            const errorMessage: Message = { role: 'model', text: 'Sorry, I encountered an error. Please try again.' };
            setMessages(prev => [...prev, errorMessage]);
        } finally {
            setIsLoading(false);
        }
    };

    const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter' && !isLoading) {
            handleSend();
        }
    };
    
    return (
        <div className="flex flex-col h-[calc(100vh-4rem)] max-w-3xl mx-auto">
            <div className="flex items-center space-x-4 mb-2">
                <ChatIcon />
                <h1 className="text-2xl font-bold text-white">AI Chatbot</h1>
            </div>
            <p className="text-gray-400 mb-4">Chat with Gemini. Powered by Google Search for up-to-date information.</p>

            <div className="flex-1 overflow-y-auto bg-gray-800/50 rounded-xl p-4 border border-gray-700/50">
                <div className="space-y-4">
                    {messages.map((msg, index) => (
                        <div key={index} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                            <div className={`max-w-lg p-3 rounded-lg ${msg.role === 'user' ? 'bg-indigo-600 text-white' : 'bg-gray-700 text-gray-200'}`}>
                                <p className="whitespace-pre-wrap">{msg.text}</p>
                                {msg.sources && msg.sources.length > 0 && (
                                    <div className="mt-3 pt-2 border-t border-gray-600">
                                        <h4 className="text-xs font-semibold mb-1 text-gray-400">Sources:</h4>
                                        <ul className="text-xs space-y-1">
                                            {msg.sources.map((source, i) => (
                                                source.web && <li key={i}><a href={source.web.uri} target="_blank" rel="noopener noreferrer" className="text-indigo-300 hover:underline break-all">{source.web.title || source.web.uri}</a></li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                    {isLoading && (
                         <div className="flex justify-start">
                             <div className="max-w-lg p-3 rounded-lg bg-gray-700 text-gray-200 flex items-center space-x-2">
                               <div className="w-2 h-2 bg-gray-400 rounded-full animate-pulse delay-75"></div>
                               <div className="w-2 h-2 bg-gray-400 rounded-full animate-pulse delay-150"></div>
                               <div className="w-2 h-2 bg-gray-400 rounded-full animate-pulse delay-300"></div>
                             </div>
                         </div>
                    )}
                    <div ref={messagesEndRef} />
                </div>
            </div>

            <div className="mt-4">
                <div className="flex items-center bg-gray-800 rounded-xl border border-gray-700/50 p-2">
                    <input
                        type="text"
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyPress={handleKeyPress}
                        placeholder="Ask anything..."
                        disabled={isLoading}
                        className="flex-1 bg-transparent text-gray-200 placeholder-gray-500 focus:outline-none px-2"
                    />
                    <button onClick={handleSend} disabled={isLoading} className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-800/50 text-white font-semibold py-2 px-4 rounded-lg transition">
                        Send
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ChatView;
