import React, { useState, useCallback, useEffect } from 'react';
import { generateVideoFromImage } from '../services/geminiService';
import { saveState, loadState } from '../services/configService';
import logService from '../services/logService';
import { MovieIcon, DownloadIcon, RefreshIcon, VideoIcon } from '../components/icons/Icons';
import { downloadFile } from '../utils/fileUtils';

interface Scene {
    scene_number: number;
    prompt: string;
}

type AspectRatio = "16:9" | "9:16";

const GenerateMovieView: React.FC = () => {
    const [scenes, setScenes] = useState<Scene[]>(() => loadState('storyScenes', []));
    const [storyboardImages, setStoryboardImages] = useState<Record<number, string>>(() => loadState('storyboardImages', {}));
    const [generatedVideos, setGeneratedVideos] = useState<Record<number, string>>(() => loadState('generatedMovieClips', {}));
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [loadingScene, setLoadingScene] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [aspectRatio, setAspectRatio] = useState<AspectRatio>(() => {
        const storedRatio = loadState('storyboardAspectRatio', '16:9');
        return ['16:9', '9:16'].includes(storedRatio) ? storedRatio : '16:9';
    });
    const [isKeySelected, setIsKeySelected] = useState<boolean>(false);
    
    // Persist generated video clips
    useEffect(() => {
        saveState('generatedMovieClips', generatedVideos);
    }, [generatedVideos]);

    // Check for Veo API key on mount and on error
    useEffect(() => {
        const checkKey = async () => {
            if (window.aistudio) {
                const hasKey = await window.aistudio.hasSelectedApiKey();
                setIsKeySelected(hasKey);
            }
        };
        checkKey();
    }, [error]);

    const handleLoadStoryboard = useCallback(() => {
        logService.add('INFO', 'User refreshed storyboard data for movie generation.');
        setScenes(loadState<Scene[]>('storyScenes', []));
        setStoryboardImages(loadState<Record<number, string>>('storyboardImages', {}));
        setError(null);
    }, []);
    
    // Load data when the view is mounted
    useEffect(() => {
        handleLoadStoryboard();
    }, [handleLoadStoryboard]);

    const handleSelectKey = async () => {
        if (window.aistudio) {
            try {
                logService.add('INFO', 'User opened Veo API key selection dialog.');
                await window.aistudio.openSelectKey();
                const hasKey = await window.aistudio.hasSelectedApiKey();
                setIsKeySelected(hasKey);
                if (hasKey) {
                    setError(null);
                    logService.add('INFO', 'Veo API key selected successfully.');
                }
            } catch (e) {
                const errorMsg = "Failed to open API Key selection dialog.";
                logService.add('ERROR', errorMsg);
                setError(errorMsg);
            }
        }
    };

    const handleGenerateMovie = useCallback(async () => {
        if (!isKeySelected) {
            setError("Please select an API Key for Veo to generate the movie.");
            return;
        }
        if (scenes.length === 0 || Object.keys(storyboardImages).length === 0) {
            setError("No storyboard data found. Please complete 'Build Story' and 'Make Storyboard' first.");
            logService.add('WARN', 'Movie generation failed: No storyboard data.');
            return;
        }

        logService.add('INFO', 'User initiated movie generation.');
        setIsLoading(true);
        setGeneratedVideos({});
        setError(null);

        for (const scene of scenes) {
            if (!storyboardImages[scene.scene_number]) {
                logService.add('WARN', `Skipping Scene ${scene.scene_number}: No image found.`);
                continue;
            }

            setLoadingScene(scene.scene_number);
            try {
                const imageUrl = storyboardImages[scene.scene_number];
                const parts = imageUrl.split(';base64,');
                const mimeType = parts[0].split(':')[1];
                const base64Data = parts[1];
                
                const videoUrl = await generateVideoFromImage(
                    scene.prompt, 
                    { data: base64Data, mimeType },
                    aspectRatio
                );
                setGeneratedVideos(prev => ({ ...prev, [scene.scene_number]: videoUrl }));

            } catch (err) {
                const errorMsg = err instanceof Error ? err.message : 'An unknown error occurred.';
                logService.add('ERROR', `Failed to generate video for Scene ${scene.scene_number}: ${errorMsg}`);
                
                if (errorMsg.includes("Requested entity was not found") || errorMsg.includes("404")) {
                    setError(`Video generation failed for Scene ${scene.scene_number} (404 Not Found). The selected API Key might be invalid or have expired. Please select a key again.`);
                    setIsKeySelected(false);
                } else {
                    setError(`Failed on Scene ${scene.scene_number}: ${errorMsg}. Please try again.`);
                }
                break; // Stop generation on first error
            }
        }

        setIsLoading(false);
        setLoadingScene(null);
    }, [scenes, storyboardImages, aspectRatio, isKeySelected]);

    return (
        <div className="h-full flex flex-col">
            <div className="flex items-center space-x-4 mb-2">
                <MovieIcon />
                <h1 className="text-2xl font-bold text-white">Generate Movie</h1>
            </div>
            <p className="text-gray-400 mb-6">Bring your storyboard to life. This tool generates a video clip for each scene using its image and prompt.</p>

            <div className="bg-gray-800 p-4 rounded-xl border border-gray-700/50 mb-6 space-y-4">
                <p className="text-sm text-gray-400">The aspect ratio is locked to <span className="font-bold text-indigo-400">{aspectRatio}</span> based on your 'Make Storyboard' settings. Veo only supports 16:9 and 9:16 for this operation.</p>
                <div className="flex flex-col sm:flex-row gap-3">
                    <button onClick={handleGenerateMovie} disabled={isLoading || scenes.length === 0 || !isKeySelected} className="w-full flex-1 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-800/50 disabled:cursor-not-allowed text-white font-bold py-3 px-4 rounded-lg transition flex items-center justify-center">
                       {isLoading ? `Generating Scene ${loadingScene}...` : 'Generate Movie from Storyboard'}
                    </button>
                    <button onClick={handleLoadStoryboard} disabled={isLoading} className="w-full sm:w-auto bg-gray-600 hover:bg-gray-700 disabled:opacity-50 text-white font-semibold py-3 px-4 rounded-lg transition flex items-center justify-center gap-2">
                        <RefreshIcon /> Refresh Storyboard
                    </button>
                </div>
                {!isKeySelected && (
                    <div className="bg-yellow-900/50 border border-yellow-600 text-yellow-200 p-4 rounded-lg text-center space-y-2">
                        <h3 className="font-bold">API Key Required for Veo</h3>
                        <p className="text-sm">To generate videos, you must select a project-specific API Key.</p>
                        <button onClick={handleSelectKey} className="bg-yellow-500 hover:bg-yellow-600 text-black font-bold py-2 px-5 rounded-lg transition text-sm">
                            Select API Key
                        </button>
                    </div>
                )}
            </div>
            
            {error && <div className="mb-4 text-red-400 bg-red-900/50 p-3 rounded-lg">{error}</div>}

            <div className="flex-1 overflow-y-auto pr-2">
                {scenes.length === 0 ? (
                    <div className="flex items-center justify-center h-full text-gray-500 text-center">
                        <div>
                            <p>No storyboard data loaded.</p>
                            <p className="text-sm">Please go to 'Build Story' and 'Make Storyboard' first.</p>
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        {scenes.map(scene => (
                            <div key={scene.scene_number} className="bg-gray-800/70 p-4 rounded-lg border border-gray-700/50 flex flex-col">
                                <div className="aspect-[16/9] bg-gray-900/50 rounded-md mb-3 flex items-center justify-center relative">
                                    {generatedVideos[scene.scene_number] ? (
                                        <video src={generatedVideos[scene.scene_number]} controls loop className="w-full h-full object-cover rounded-md" />
                                    ) : storyboardImages[scene.scene_number] ? (
                                        <img src={storyboardImages[scene.scene_number]} alt={`Scene ${scene.scene_number}`} className="w-full h-full object-cover rounded-md" />
                                    ) : (
                                        <div className="text-gray-500 text-xs text-center">Image not found</div>
                                    )}
                                    {loadingScene === scene.scene_number && (
                                        <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center rounded-md">
                                            <svg className="animate-spin h-8 w-8 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                                            <p className="mt-2 text-sm">Generating video...</p>
                                        </div>
                                    )}
                                </div>
                                <div className="flex justify-between items-start">
                                    <h4 className="font-bold text-indigo-400">Scene {scene.scene_number}</h4>
                                    {generatedVideos[scene.scene_number] && (
                                        <button onClick={() => downloadFile(generatedVideos[scene.scene_number], `movie-clip-${scene.scene_number}.mp4`)} className="flex items-center gap-1.5 bg-gray-700 hover:bg-gray-600 text-white font-semibold py-1 px-2 rounded-lg text-xs transition" title="Download Clip">
                                            <DownloadIcon />
                                        </button>
                                    )}
                                </div>
                                <p className="text-gray-300 text-sm flex-1 mt-1">{scene.prompt}</p>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

export default GenerateMovieView;
