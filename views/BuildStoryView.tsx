import React, { useState, useCallback, useEffect } from 'react';
import { generateStoryScenes, generateStoryIdeas } from '../services/geminiService';
import { PencilIcon, CopyIcon, SparklesIcon } from '../components/icons/Icons';
import { saveState, loadState } from '../services/configService';
import logService from '../services/logService';

interface Scene {
    scene_number: number;
    prompt: string;
}

const BuildStoryView: React.FC = () => {
    const [theme, setTheme] = useState<string>(() => loadState('storyTheme', 'A lone astronaut discovers an ancient alien artifact on a desolate moon, which begins to communicate with her through memories of her past.'));
    const [scenes, setScenes] = useState<Scene[]>(() => loadState('storyScenes', []));
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const [copiedScene, setCopiedScene] = useState<number | null>(null);
    const [selectedGenre, setSelectedGenre] = useState<string | null>(null);
    const [recommendations, setRecommendations] = useState<string[]>([]);
    const [isRecommending, setIsRecommending] = useState<boolean>(false);
    const [recommendationError, setRecommendationError] = useState<string | null>(null);

    const genres = ['Sci-Fi', 'Fantasy', 'Horror', 'Comedy', 'Drama', 'Thriller', 'Mystery'];

    useEffect(() => {
        saveState('storyTheme', theme);
    }, [theme]);

    useEffect(() => {
        saveState('storyScenes', scenes);
    }, [scenes]);

    const handleGenerate = useCallback(async () => {
        if (!theme) {
            const errorMsg = 'Please enter a story theme or idea.';
            logService.add('WARN', `Story generation validation failed: ${errorMsg}`);
            setError(errorMsg);
            return;
        }
        logService.add('INFO', 'User initiated story scene generation.');
        setIsLoading(true);
        setError(null);
        setScenes([]);

        try {
            const result = await generateStoryScenes(theme);
            setScenes(result);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'An unknown error occurred.');
            // Error logged in geminiService
        } finally {
            setIsLoading(false);
        }
    }, [theme]);
    
    const handleGetRecommendations = async () => {
        logService.add('INFO', 'User requested AI story recommendations.');
        setIsRecommending(true);
        setRecommendationError(null);
        setRecommendations([]);

        try {
            const result = await generateStoryIdeas(theme, selectedGenre);
            setRecommendations(result);
        } catch (err) {
            setRecommendationError(err instanceof Error ? err.message : 'An unknown error occurred.');
        } finally {
            setIsRecommending(false);
        }
    };

    const handleCopy = (prompt: string, sceneNumber: number) => {
        navigator.clipboard.writeText(prompt);
        logService.add('DEBUG', `Copied prompt for Scene ${sceneNumber}.`);
        setCopiedScene(sceneNumber);
        setTimeout(() => setCopiedScene(null), 2000); // Reset after 2 seconds
    };

    const anyLoading = isLoading || isRecommending;

    return (
        <div className="h-full flex flex-col">
            <div className="flex items-center space-x-4 mb-2">
                <PencilIcon />
                <h1 className="text-2xl font-bold text-white">Build Story</h1>
            </div>
            <p className="text-gray-400 mb-8">Enter a theme and let AI generate a storyboard of up to 20 cinematic scenes.</p>
            
            <div className="flex flex-col lg:flex-row gap-6 flex-1 min-h-0">
                {/* Left Panel: Input */}
                <div className="lg:w-1/3 flex flex-col overflow-y-auto pr-2">
                    <div className="space-y-6">
                        <div className="bg-gray-800 p-6 rounded-xl border border-gray-700/50">
                            <label htmlFor="theme" className="block text-sm font-medium text-gray-300 mb-2">Story Theme</label>
                            <textarea
                                id="theme"
                                rows={5}
                                className="w-full bg-gray-900/50 rounded-lg px-4 py-2 text-gray-200 border border-gray-700 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition"
                                placeholder="e.g., A detective in a cyberpunk city hunts a rogue AI."
                                value={theme}
                                onChange={(e) => setTheme(e.target.value)}
                            />
                        </div>

                        <div className="bg-gray-800 p-6 rounded-xl border border-gray-700/50">
                            <label className="block text-sm font-medium text-gray-300 mb-3">Select a Genre (Optional)</label>
                            <div className="flex flex-wrap gap-2">
                                {genres.map(genre => (
                                    <button
                                        key={genre}
                                        onClick={() => setSelectedGenre(genre === selectedGenre ? null : genre)}
                                        className={`py-1.5 px-3 rounded-full font-semibold text-xs transition ${
                                            selectedGenre === genre
                                                ? 'bg-indigo-600 text-white'
                                                : 'bg-gray-700 hover:bg-gray-600 text-gray-300'
                                        }`}
                                    >
                                        {genre}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-3">
                            <button
                                onClick={handleGenerate}
                                disabled={anyLoading}
                                className="w-full flex-1 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-800/50 disabled:cursor-not-allowed text-white font-bold py-3 px-4 rounded-lg transition flex items-center justify-center"
                            >
                                {isLoading ? (
                                    <>
                                        <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                                        Generating...
                                    </>
                                ) : 'Generate Scenes'}
                            </button>
                            <button
                                onClick={handleGetRecommendations}
                                disabled={anyLoading}
                                className="w-full sm:w-auto bg-green-600 hover:bg-green-700 disabled:bg-green-800/50 disabled:cursor-not-allowed text-white font-bold py-3 px-4 rounded-lg transition flex items-center justify-center gap-2"
                            >
                                {isRecommending ? (
                                    <>
                                        <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                                        Getting Ideas...
                                    </>
                                ) : (
                                    <><SparklesIcon /> AI Recommendation</>
                                )}
                            </button>
                        </div>
                        {error && <div className="text-red-400 bg-red-900/50 p-3 rounded-lg">{error}</div>}
                        {recommendationError && <div className="text-red-400 bg-red-900/50 p-3 rounded-lg">{recommendationError}</div>}
                        
                        {(isRecommending || recommendations.length > 0) && (
                            <div className="bg-gray-800 p-4 rounded-xl border border-gray-700/50">
                                <h3 className="text-md font-semibold mb-3 text-white">AI Recommendations</h3>
                                {isRecommending ? (
                                    <div className="space-y-3">
                                        {[...Array(3)].map((_, i) => (
                                            <div key={i} className="animate-pulse bg-gray-700/50 p-3 rounded-lg">
                                                <div className="h-3 bg-gray-600 rounded w-full mb-2"></div>
                                                <div className="h-3 bg-gray-600 rounded w-5/6"></div>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        {recommendations.map((rec, index) => (
                                            <button
                                                key={index}
                                                onClick={() => {
                                                    setTheme(rec);
                                                    logService.add('DEBUG', `User selected AI recommendation.`);
                                                }}
                                                className="w-full text-left text-sm text-gray-300 bg-gray-900/50 hover:bg-indigo-900/50 p-3 rounded-lg border border-gray-700/50 transition"
                                            >
                                                {rec}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {/* Right Panel: Results */}
                <div className="lg:w-2/3 bg-gray-800 p-4 rounded-xl border border-gray-700/50 flex-1 flex flex-col min-h-0">
                    <h3 className="text-lg font-semibold mb-4 text-white px-2">Generated Scenes</h3>
                    <div className="overflow-y-auto flex-1 pr-2">
                        {isLoading ? (
                            <div className="space-y-4">
                                {[...Array(5)].map((_, i) => (
                                <div key={i} className="animate-pulse bg-gray-700/50 p-4 rounded-lg">
                                    <div className="h-4 bg-gray-600 rounded w-1/4 mb-3"></div>
                                    <div className="h-3 bg-gray-600 rounded w-full mb-2"></div>
                                    <div className="h-3 bg-gray-600 rounded w-5/6"></div>
                                </div>
                                ))}
                            </div>
                        ) : scenes.length > 0 ? (
                            <div className="space-y-4">
                                {scenes.map(scene => (
                                    <div key={scene.scene_number} className="bg-gray-900/50 p-4 rounded-lg border border-gray-700/50">
                                        <div className="flex justify-between items-center mb-2">
                                            <h4 className="font-bold text-indigo-400">Scene {scene.scene_number}</h4>
                                            <button
                                                onClick={() => handleCopy(scene.prompt, scene.scene_number)}
                                                className="flex items-center gap-2 text-xs bg-gray-700 hover:bg-gray-600 text-gray-300 font-semibold py-1 px-2 rounded-md transition"
                                            >
                                                <CopyIcon />
                                                {copiedScene === scene.scene_number ? 'Copied!' : 'Copy'}
                                            </button>
                                        </div>
                                        <p className="text-gray-300 text-sm">{scene.prompt}</p>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="flex items-center justify-center h-full text-gray-500 text-center">
                                <p>Generated scenes will appear here.</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default BuildStoryView;