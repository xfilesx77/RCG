import React, { useState, useEffect } from 'react';
import { RobotIcon, ChevronDownIcon, ChevronUpIcon } from '../components/icons/Icons';
import { AppConfig, getConfig, setConfig, subscribeToConfig } from '../services/configService';
import logService from '../services/logService';

const SettingsView: React.FC = () => {
  const [detailsVisible, setDetailsVisible] = useState(true);
  // Use a local state that is initialized and kept in sync with the central store.
  const [localConfig, setLocalConfig] = useState<AppConfig>(getConfig());
  const [saved, setSaved] = useState(false);

  // Subscribe to any changes in the central config store to keep the UI up-to-date.
  useEffect(() => {
    const unsubscribe = subscribeToConfig(() => {
        setLocalConfig(getConfig());
    });
    // Clean up the subscription on component unmount
    return () => unsubscribe();
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    // Update the local state immediately for a responsive UI.
    setLocalConfig(prev => ({ ...prev, [name as keyof AppConfig]: value }));
    setSaved(false); // Reset saved status on change
  };

  const InputField: React.FC<{ label: string; name: keyof AppConfig; value: string; type?: string; readOnly?: boolean; placeholder?: string; description?: string; }> = ({ label, name, value, type = 'text', readOnly = false, placeholder, description }) => (
    <div>
      <label className="block text-sm font-medium text-gray-400 mb-1">{label}</label>
      {description && <p className="text-xs text-gray-500 mb-2">{description}</p>}
      <input
        type={type}
        name={name}
        value={value}
        onChange={handleChange}
        readOnly={readOnly}
        placeholder={placeholder}
        className={`w-full bg-gray-900/50 rounded-lg px-4 py-2.5 text-gray-200 border border-gray-700 focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 transition ${readOnly ? 'opacity-70 cursor-not-allowed' : ''} ${type === 'password' ? 'font-mono' : ''}`}
      />
    </div>
  );

  const ReadOnlyField: React.FC<{ label: string; value: string; }> = ({ label, value }) => (
    <div>
      <label className="block text-sm font-medium text-gray-400 mb-1">{label}</label>
      <input
        type="text"
        value={value}
        readOnly
        className="w-full bg-gray-900/50 rounded-lg px-4 py-2.5 text-gray-200 border border-gray-700 focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 transition opacity-70 cursor-not-allowed"
      />
    </div>
  );

  const handleSave = () => {
    // Push the local state changes to the central store, which persists it.
    setConfig(localConfig);
    logService.add('INFO', 'User saved AI configuration.');
    setSaved(true);
    setTimeout(() => setSaved(false), 3000); // Hide message after 3 seconds
  };

  return (
    <div className="max-w-3xl">
      <div className="flex items-center space-x-4 mb-2">
        <RobotIcon />
        <h1 className="text-2xl font-bold text-white">AI CONFIGURATION</h1>
      </div>
      <p className="text-gray-400 mb-8">AI provider configuration for all workflows - used for all workflows</p>
      
      <div className="bg-gray-800 rounded-xl p-6 border border-gray-700/50">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">AI provider configuration used by all workflows</h2>
            <div className="flex items-center space-x-2 mt-1">
              <span className={`w-2 h-2 rounded-full ${localConfig.apiKey ? 'bg-green-500' : 'bg-yellow-500'}`}></span>
              <span className={`${localConfig.apiKey ? 'text-green-400' : 'text-yellow-400'} text-sm`}>
                {localConfig.apiKey ? 'Configured' : 'Awaiting Configuration'}
              </span>
            </div>
          </div>
        </div>

        <button 
          onClick={() => setDetailsVisible(!detailsVisible)}
          className="w-full flex justify-between items-center bg-gray-700/50 hover:bg-gray-700 border border-indigo-500/50 text-white font-semibold py-2 px-4 rounded-lg my-6 transition-colors"
        >
          <span>{detailsVisible ? 'Hide Detail' : 'Show Detail'}</span>
          {detailsVisible ? <ChevronUpIcon /> : <ChevronDownIcon />}
        </button>

        {detailsVisible && (
          <div className="space-y-4">
            <ReadOnlyField label="Configuration Name" value="Mova" />
            <ReadOnlyField label="AI Provider" value="Google Gemini" />
            <ReadOnlyField label="Model" value="Gemini 2.5 Flash & Veo 3.1" />
            <InputField 
              label="API Key" 
              name="apiKey"
              value={localConfig.apiKey}
              type="password"
              placeholder="Enter your Google Gemini API Key"
            />
             <InputField 
              label="Whisk Bearer Token" 
              name="bearerToken"
              value={localConfig.bearerToken}
              type="password"
              placeholder="Enter your Whisk authentication token"
              description="Enter your authentication token from the Whisk service for custom workflows."
            />
            <div className="pt-4">
                 <button 
                    onClick={handleSave}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 px-4 rounded-lg transition"
                >
                    {saved ? 'Configuration Saved!' : 'Save Configuration'}
                </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SettingsView;
