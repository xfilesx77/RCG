import React, { useState } from 'react';
import Sidebar from './components/Sidebar';
import SettingsView from './pages/Settings';
import GenerateImageView from './pages/GenerateImage';
import PromptToVideoView from './pages/PromptToVideo';
import AnalyzeImageView from './pages/AnalyzeImage';
import ChatView from './pages/Chat';
import PlaceholderView from './views/PlaceholderView';
import ImageFromImageView from './pages/ImageFromImage';
import GenerateCharacterView from './pages/GenerateCharacter';
import BuildStoryView from './pages/BuildStory';
import MakeStoryBoardView from './pages/MakeStoryBoard';
import GenerateMovieView from './pages/GenerateMovie';
import LogsView from './pages/Logs';
import { View } from './types';

const App: React.FC = () => {
  const [currentView, setCurrentView] = useState<View>(View.Settings);

  // A list of views that have a dedicated component and should have their state preserved.
  const implementedViews = [
    View.Settings,
    View.GenerateImage,
    View.ImageFromImage,
    View.PromptToVideo,
    View.AnalyzeImage,
    View.Chat,
    View.GenerateCharacter,
    View.BuildStory,
    View.MakeStoryBoard,
    View.GenerateMovie,
    View.Logs,
  ];

  const getPageView = (view: View) => {
    // Check if the view is not implemented or is a special case like Logout
    if (!implementedViews.includes(view)) {
      if (view === View.Logout) return null; // Logout is an action, not a view
      
      const viewName = Object.keys(View).find(key => View[key as keyof typeof View] === view) || 'Page';
      return <PlaceholderView title={viewName.replace(/_/g, ' ')} />;
    }
    return null; // It's an implemented view, will be handled by the persistent components below.
  }

  return (
    <div className="flex h-screen bg-gray-900 text-gray-100 font-sans">
      <Sidebar currentView={currentView} setCurrentView={setCurrentView} />
      <main className="flex-1 overflow-y-auto">
        <div className="p-4 sm:p-6 md:p-8 h-full">
          {/* Render all persistent views but only show the active one */}
          <div style={{ display: currentView === View.Settings ? 'block' : 'none' }} className="h-full">
            <SettingsView />
          </div>
          <div style={{ display: currentView === View.GenerateImage ? 'block' : 'none' }} className="h-full">
            <GenerateImageView />
          </div>
          <div style={{ display: currentView === View.ImageFromImage ? 'block' : 'none' }} className="h-full">
            <ImageFromImageView />
          </div>
          <div style={{ display: currentView === View.GenerateCharacter ? 'block' : 'none' }} className="h-full">
            <GenerateCharacterView />
          </div>
          <div style={{ display: currentView === View.PromptToVideo ? 'block' : 'none' }} className="h-full">
            <PromptToVideoView />
          </div>
          <div style={{ display: currentView === View.AnalyzeImage ? 'block' : 'none' }} className="h-full">
            <AnalyzeImageView />
          </div>
          <div style={{ display: currentView === View.Chat ? 'block' : 'none' }} className="h-full">
            <ChatView />
          </div>
          <div style={{ display: currentView === View.BuildStory ? 'block' : 'none' }} className="h-full">
            <BuildStoryView />
          </div>
          <div style={{ display: currentView === View.MakeStoryBoard ? 'block' : 'none' }} className="h-full">
            <MakeStoryBoardView />
          </div>
          <div style={{ display: currentView === View.GenerateMovie ? 'block' : 'none' }} className="h-full">
            <GenerateMovieView />
          </div>
          <div style={{ display: currentView === View.Logs ? 'block' : 'none' }} className="h-full">
            <LogsView />
          </div>
          
          {/* Render a placeholder for any view that is not in the persistent list */}
          {getPageView(currentView)}
        </div>
      </main>
    </div>
  );
};

export default App;