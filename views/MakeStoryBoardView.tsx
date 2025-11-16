import React, { useState, useCallback, useEffect } from 'react';
import { generateImage } from '../services/geminiService';
import { saveState, loadState } from '../services/configService';
import logService from '../services/logService';
import { ImageIcon, DownloadIcon, EyeIcon, RefreshIcon } from '../components/icons/Icons';
import { downloadFile } from '../utils/fileUtils';

interface Scene {
    scene_number: number;
    prompt: string;
}

type AspectRatio = "1:1" | "16:9" | "9:16" | "4:3" | "3:4";

const MakeStoryBoardView: React.FC = () => {
    const [scenes, setScenes] = useState<Scene[]>(() => loadState('storyScenes', []));
    const [storyboardImages, setStoryboardImages] = useState<Record<number, string>>(() => loadState('storyboardImages', {}));
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [loadingScene, setLoadingScene] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [aspectRatio, setAspectRatio] = useState<AspectRatio>(() => loadState('storyboardAspectRatio', '16:9'));
    const [modalImage, setModalImage] = useState<string | null>(null);

    const aspectRatios: AspectRatio[] = ["16:9", "4:3", "1:1", "3:4", "9:16"];

    useEffect(() => {
        saveState('storyboardAspectRatio', aspectRatio);
    }, [aspectRatio]);

    useEffect(() => {
        saveState('storyboardImages', storyboardImages);
    }, [storyboardImages]);

    const handleRefreshScenes = useCallback(() => {
        logService.add('INFO', 'User refreshed scenes for storyboard.');
        const loadedScenes = loadState<Scene[]>('storyScenes', []);
        setScenes(loadedScenes);
        // Clear images if scenes have changed
        if (JSON.stringify(scenes) !== JSON.stringify(loadedScenes)) {
            setStoryboardImages({});
        }
        setError(null);
    }, [scenes]);
    
    // Refresh scenes when the view becomes visible
    useEffect(() => {
        handleRefreshScenes();
    }, []);

    const handleGenerateStoryboard = useCallback(async () => {
        if (scenes.length === 0) {
            setError("No scenes found. Please generate scenes in the 'Build Story' view first.");
            logService.add('WARN', 'Storyboard generation failed: No scenes loaded.');
            return;
        }
        logService.add('INFO', 'User initiated storyboard generation.');
        setIsLoading(true);
        setStoryboardImages({});
        setError(null);

        for (const scene of scenes) {
            setLoadingScene(scene.scene_number);
            try {
                const imageUrl = await generateImage(scene.prompt, aspectRatio);
                setStoryboardImages(prev => ({ ...prev, [scene.scene_number]: imageUrl }));
            } catch (err) {
                const errorMsg = err instanceof Error ? err.message : 'An unknown error occurred.';
                logService.add('ERROR', `Failed to generate image for Scene ${scene.scene_number}: ${errorMsg}`);
                setError(`Failed on Scene ${scene.scene_number}. Please try again.`);
                break; // Stop generation on first error
            }
        }

        setIsLoading(false);
        setLoadingScene(null);
    }, [scenes, aspectRatio]);
    
    return (
        <div className="h-full flex flex-col">
            {modalImage && (
                <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4" onClick={() => setModalImage(null)}>
                    <div className="relative max-w-4xl max-h-[90vh] bg-gray-900 rounded-lg p-2 shadow-2xl" onClick={(e) => e.stopPropagation()}>
                        <img src={modalImage} alt="Preview" className="max-w-full max-h-[calc(90vh-1rem)] object-contain rounded" />
                        <button 
                            onClick={() => setModalImage(null)} 
                            className="absolute -top-2 -right-2 bg-gray-800 text-white rounded-full p-1.5 hover:bg-gray-700 transition border border-gray-600"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                        </button>
                    </div>
                </div>
            )}
            <div className="flex items-center space-x-4 mb-2">
                <ImageIcon />
                <h1 className="text-2xl font-bold text-white">Make Storyboard</h1>
            </div>
            <p className="text-gray-400 mb-6">Visualize the scenes from your story. This tool will generate an image for each scene prompt created in the 'Build Story' view.</p>

            <div className="bg-gray-800 p-4 rounded-xl border border-gray-700/50 mb-6 space-y-4">
                <div>
                    <label className="block text-sm font-medium text-gray-300 mb-3">Image Aspect Ratio</label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                        {aspectRatios.map(ar => (
                            <button key={ar} onClick={() => setAspectRatio(ar)} disabled={isLoading} className={`py-2 px-4 rounded-lg font-semibold text-sm transition ${aspectRatio === ar ? 'bg-indigo-600 text-white' : 'bg-gray-700 hover:bg-gray-600 text-gray-300 disabled:opacity-50'}`}>
                                {ar}
                            </button>
                        ))}
                    </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-3">
                    <button onClick={handleGenerateStoryboard} disabled={isLoading || scenes.length === 0} className="w-full flex-1 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-800/50 disabled:cursor-not-allowed text-white font-bold py-3 px-4 rounded-lg transition flex items-center justify-center">
                       {isLoading ? 'Generating...' : 'Generate Storyboard'}
                    </button>
                    <button onClick={handleRefreshScenes} disabled={isLoading} className="w-full sm:w-auto bg-gray-600 hover:bg-gray-700 disabled:opacity-50 text-white font-semibold py-3 px-4 rounded-lg transition flex items-center justify-center gap-2">
                        <RefreshIcon /> Refresh Scenes
                    </button>
                </div>
            </div>
            
            {error && <div className="mb-4 text-red-400 bg-red-900/50 p-3 rounded-lg">{error}</div>}

            <div className="flex-1 overflow-y-auto pr-2">
                {scenes.length === 0 ? (
                    <div className="flex items-center justify-center h-full text-gray-500 text-center">
                        <div>
                            <p>No story scenes loaded.</p>
                            <p className="text-sm">Please go to 'Build Story' to generate scenes first.</p>
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        {scenes.map(scene => (
                            <div key={scene.scene_number} className="bg-gray-800/70 p-4 rounded-lg border border-gray-700/50 flex flex-col">
                                <div className="aspect-[16/9] bg-gray-900/50 rounded-md mb-3 flex items-center justify-center relative">
                                    {storyboardImages[scene.scene_number] ? (
                                        <>
                                            <img src={storyboardImages[scene.scene_number]} alt={`Scene ${scene.scene_number}`} className="w-full h-full object-cover rounded-md" />
                                            <div className="absolute inset-0 bg-black/60 flex items-center justify-center gap-2 opacity-0 hover:opacity-100 transition-opacity">
                                                <button onClick={() => setModalImage(storyboardImages[scene.scene_number])} className="p-2 bg-gray-700/80 rounded-full text-white hover:bg-gray-600 transition" title="View"><EyeIcon /></button>
                                                <button onClick={() => downloadFile(storyboardImages[scene.scene_number], `storyboard-scene-${scene.scene_number}.png`)} className="p-2 bg-gray-700/80 rounded-full text-white hover:bg-gray-600 transition" title="Download"><DownloadIcon /></button>
                                            </div>
                                        </>
                                    ) : loadingScene === scene.scene_number ? (
                                        <svg className="animate-spin h-8 w-8 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                                    ) : (
                                        <ImageIcon />
                                    )}
                                </div>
                                <h4 className="font-bold text-indigo-400">Scene {scene.scene_number}</h4>
                                <p className="text-gray-300 text-sm flex-1">{scene.prompt}</p>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

export default MakeStoryBoardView;