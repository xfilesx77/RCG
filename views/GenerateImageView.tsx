import React, { useState, useCallback, useEffect } from 'react';
import { generateImage } from '../services/geminiService';
import { downloadFile } from '../utils/fileUtils';
import { ImageIcon, DownloadIcon } from '../components/icons/Icons';
import { saveState, loadState } from '../services/configService';
import logService from '../services/logService';

type AspectRatio = "1:1" | "16:9" | "9:16" | "4:3" | "3:4";

const GenerateImageView: React.FC = () => {
    const [prompt, setPrompt] = useState<string>(() => loadState('generateImagePrompt', 'A photorealistic image of a futuristic city on a distant planet, with flying cars and towering skyscrapers, sunset.'));
    const [aspectRatio, setAspectRatio] = useState<AspectRatio>(() => loadState('generateImageAspectRatio', '16:9'));
    const [generatedImage, setGeneratedImage] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);

    const aspectRatios: AspectRatio[] = ["1:1", "16:9", "9:16", "4:3", "3:4"];

    useEffect(() => {
        saveState('generateImagePrompt', prompt);
    }, [prompt]);

    useEffect(() => {
        saveState('generateImageAspectRatio', aspectRatio);
    }, [aspectRatio]);

    const handleGenerate = useCallback(async () => {
        if (!prompt) {
            const errorMsg = 'Please enter a prompt.';
            logService.add('WARN', `Generate image validation failed: ${errorMsg}`);
            setError(errorMsg);
            return;
        }
        logService.add('INFO', 'User initiated image generation.');
        setIsLoading(true);
        setError(null);
        setGeneratedImage(null);

        try {
            const imageUrl = await generateImage(prompt, aspectRatio);
            setGeneratedImage(imageUrl);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'An unknown error occurred.');
            // The error is already logged in geminiService, so no need to log it here again.
        } finally {
            setIsLoading(false);
        }
    }, [prompt, aspectRatio]);

    return (
        <div>
            <div className="flex items-center space-x-4 mb-2">
                <ImageIcon />
                <h1 className="text-2xl font-bold text-white">Generate Image</h1>
            </div>
            <p className="text-gray-400 mb-8">Create stunning visuals from text prompts using Imagen 4.</p>

            <div className="space-y-6">
                <div className="bg-gray-800 p-6 rounded-xl border border-gray-700/50">
                    <label htmlFor="prompt" className="block text-sm font-medium text-gray-300 mb-2">Prompt</label>
                    <textarea
                        id="prompt"
                        rows={3}
                        className="w-full bg-gray-900/50 rounded-lg px-4 py-2 text-gray-200 border border-gray-700 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition"
                        placeholder="e.g., A majestic lion wearing a crown in a lush jungle"
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                    />
                </div>

                <div className="bg-gray-800 p-6 rounded-xl border border-gray-700/50">
                    <label className="block text-sm font-medium text-gray-300 mb-3">Aspect Ratio</label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                        {aspectRatios.map(ar => (
                            <button
                                key={ar}
                                onClick={() => setAspectRatio(ar)}
                                className={`py-2 px-4 rounded-lg font-semibold text-sm transition ${aspectRatio === ar ? 'bg-indigo-600 text-white' : 'bg-gray-700 hover:bg-gray-600 text-gray-300'}`}
                            >
                                {ar}
                            </button>
                        ))}
                    </div>
                </div>

                <button
                    onClick={handleGenerate}
                    disabled={isLoading}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-800 disabled:cursor-not-allowed text-white font-bold py-3 px-4 rounded-lg transition flex items-center justify-center"
                >
                    {isLoading ? (
                        <>
                            <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            Generating...
                        </>
                    ) : 'Generate'}
                </button>

                {error && <div className="text-red-400 bg-red-900/50 p-3 rounded-lg">{error}</div>}

                {generatedImage && (
                    <div className="bg-gray-800 p-4 rounded-xl border border-gray-700/50">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-semibold">Result</h3>
                            <button
                                onClick={() => downloadFile(generatedImage, `render-mova-image-${Date.now()}.png`)}
                                className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-1.5 px-3 rounded-lg text-sm transition"
                            >
                                <DownloadIcon />
                                Save
                            </button>
                        </div>
                        <img src={generatedImage} alt="Generated content" className="rounded-lg w-full max-w-lg mx-auto" />
                    </div>
                )}
            </div>
        </div>
    );
};

export default GenerateImageView;
