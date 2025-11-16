import React, { useState, useEffect, useRef } from 'react';
import logService, { LogEntry } from '../services/logService';
import { LogsIcon } from '../components/icons/Icons';

const LogLevelBadge: React.FC<{ level: LogEntry['level'] }> = ({ level }) => {
    const levelStyles: Record<LogEntry['level'], string> = {
        INFO: 'bg-blue-600 text-blue-100',
        ERROR: 'bg-red-600 text-red-100',
        WARN: 'bg-yellow-600 text-yellow-100',
        DEBUG: 'bg-gray-600 text-gray-100',
    };
    return (
        <span className={`px-2 py-0.5 rounded-md text-xs font-semibold ${levelStyles[level]}`}>
            {level}
        </span>
    );
};

const LogsView: React.FC = () => {
    const [logs, setLogs] = useState<LogEntry[]>(logService.getLogs());
    const logContainerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleUpdate = (updatedLogs: LogEntry[]) => {
            setLogs(updatedLogs);
        };
        logService.subscribe(handleUpdate);
        return () => logService.unsubscribe(handleUpdate);
    }, []);

    useEffect(() => {
        // Scroll to the bottom of the log container whenever new logs are added.
        if (logContainerRef.current) {
            logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
        }
    }, [logs]);
    
    const handleClear = () => {
        logService.clearLogs();
    };

    return (
        <div className="h-full flex flex-col">
            <div className="flex justify-between items-center mb-4 flex-shrink-0">
                <div className="flex items-center space-x-4">
                    <LogsIcon />
                    <h1 className="text-2xl font-bold text-white">Application Logs</h1>
                </div>
                <button
                    onClick={handleClear}
                    className="bg-red-600 hover:bg-red-700 text-white font-semibold py-2 px-4 rounded-lg transition text-sm"
                >
                    Clear Logs
                </button>
            </div>
            
            <div 
                ref={logContainerRef} 
                className="flex-1 overflow-y-auto bg-gray-800/50 rounded-xl p-4 border border-gray-700/50 font-mono text-sm text-gray-300 min-h-0"
            >
                {logs.length === 0 ? (
                    <div className="flex items-center justify-center h-full text-gray-500">
                        <p>No log entries yet. Interact with the application to generate logs.</p>
                    </div>
                ) : (
                    <div className="space-y-2">
                        {logs.map((log, index) => (
                            <div key={index} className="flex gap-4 items-start">
                                <span className="text-gray-500 whitespace-nowrap">
                                    {new Date(log.timestamp).toLocaleTimeString()}
                                </span>
                                <LogLevelBadge level={log.level} />
                                <p className="flex-1 break-words whitespace-pre-wrap">{log.message}</p>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

export default LogsView;
