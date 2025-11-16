import React, { useState } from 'react';
import { View } from '../types';
import { 
    VideoIcon, PencilIcon, MovieIcon, ImageIcon, LogsIcon, 
    SettingsIcon, LogoutIcon, SparklesIcon, DocumentScannerIcon, ChatIcon,
    PhotoStackIcon, UserCircleIcon
} from './icons/Icons';

interface SidebarProps {
  currentView: View;
  setCurrentView: (view: View) => void;
}

const NavItem: React.FC<{
  icon: React.ReactNode;
  label: string;
  view: View;
  currentView: View;
  onClick: (view: View) => void;
  collapsed: boolean;
}> = ({ icon, label, view, currentView, onClick, collapsed }) => {
  const isActive = currentView === view;
  return (
    <button
      onClick={() => onClick(view)}
      className={`w-full flex items-center ${collapsed ? 'justify-center' : 'space-x-3'} px-4 py-2.5 rounded-lg text-left text-sm font-medium transition-colors duration-200 ${
        isActive
          ? 'bg-indigo-600 text-white'
          : 'text-gray-400 hover:bg-gray-700 hover:text-white'
      }`}
    >
      {icon}
      {!collapsed && <span>{label}</span>}
    </button>
  );
};

const NavHeader: React.FC<{ children: React.ReactNode; collapsed: boolean }> = ({ children, collapsed }) => (
  <h3 className="px-4 pt-4 pb-2 text-xs font-semibold text-gray-500 uppercase tracking-wider">
    {!collapsed && children}
  </h3>
);

const Sidebar: React.FC<SidebarProps> = ({ currentView, setCurrentView }) => {
    const [collapsed, setCollapsed] = useState(false);
    
    const mainNavItems = [
        { section: 'AI TOOLS', items: [
            { icon: <ChatIcon />, label: 'AI Chatbot', view: View.Chat },
            { icon: <DocumentScannerIcon />, label: 'Analyze Image', view: View.AnalyzeImage },
        ]},
        { section: 'IMAGE', items: [
            { icon: <ImageIcon />, label: 'Generate Image', view: View.GenerateImage },
            { icon: <PhotoStackIcon />, label: 'Image From Image', view: View.ImageFromImage },
            { icon: <UserCircleIcon />, label: 'Generate Character', view: View.GenerateCharacter },
        ]},
        { section: 'VIDEO', items: [
            { icon: <VideoIcon />, label: 'Prompt to Video', view: View.PromptToVideo },
        ]},
        { section: 'Workflow (Examples)', items: [
            { icon: <PencilIcon />, label: 'Build Story', view: View.BuildStory },
            { icon: <ImageIcon />, label: 'Make StoryBoard', view: View.MakeStoryBoard },
            { icon: <MovieIcon />, label: 'Generate Movie', view: View.GenerateMovie },
        ]}
    ];

  return (
    <aside className={`${collapsed ? 'w-20' : 'w-64'} bg-gray-800/50 flex flex-col border-r border-gray-700/50 p-4 transition-all duration-200`}>
      <div className="flex items-center px-2 mb-8 justify-between">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 bg-gradient-to-tr from-purple-500 to-indigo-600 rounded-md flex items-center justify-center font-bold text-white text-xl">
            M
          </div>
          {!collapsed && <h1 className="text-xl font-bold text-white">Render Mova</h1>}
        </div>
        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          className="ml-2 p-1 rounded-md text-gray-400 hover:text-white hover:bg-gray-700 transition-colors"
        >
          {collapsed ? '»' : '«'}
        </button>
      </div>
      
      <nav className="flex-1 flex flex-col space-y-1">
        {mainNavItems.map(section => (
            <div key={section.section}>
                <NavHeader collapsed={collapsed}>{section.section}</NavHeader>
                {section.items.map(item => (
                    <NavItem
                      key={item.label}
                      {...item}
                      currentView={currentView}
                      onClick={setCurrentView}
                      collapsed={collapsed}
                    />
                ))}
            </div>
        ))}
      </nav>

      <div className="mt-auto">
        <div className="flex flex-col space-y-1">
            <NavItem icon={<LogsIcon />} label="Logs" view={View.Logs} currentView={currentView} onClick={setCurrentView} collapsed={collapsed} />
            <NavItem icon={<SettingsIcon />} label="Settings" view={View.Settings} currentView={currentView} onClick={setCurrentView} collapsed={collapsed} />
            <NavItem icon={<LogoutIcon />} label="Logout" view={View.Logout} currentView={currentView} onClick={() => alert('Logout clicked!')} collapsed={collapsed} />
        </div>
        <div className="mt-4 p-3 bg-gray-900/70 rounded-lg text-center text-xs text-gray-500">
            {!collapsed && (
              <>
                <p>Created by Ngulik AI x Siapbot!</p>
                <p>v1.0.0</p>
              </>
            )}
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;