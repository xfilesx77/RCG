import React, { useState, useEffect, useCallback, useRef } from 'react';
import { generateVideoFromPrompt, generateVideoFromImage, extendVideo } from '../services/geminiService';
import { fileToBase64, downloadFile } from '../utils/fileUtils';
import { VideoIcon, DownloadIcon } from '../components/icons/Icons';
import { Video } from '@google/genai';
import { saveState, loadState } from '../services/configService';
import logService from '../services/logService';

type AspectRatio = "16:9" | "9:16";

const loadingMessages = [
    "Warming up the digital director's chair...",
    "Choreographing pixels into motion...",
    "Teaching electrons how to act...",
    "Rendering your masterpiece, frame by frame...",
    "This can take a few minutes. Time for a coffee?",
    "Polishing the final cut...",
];

const PromptToVideoView: React.FC = () => {
    const [mode, setMode] = useState<'text' | 'image'>(() => loadState('videoMode', 'text'));
    const [prompt, setPrompt] = useState<string>(() => loadState('videoPrompt', 'A neon hologram of a cat driving at top speed'));
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [imagePreview, setImagePreview] = useState<string | null>(null);
    const [aspectRatio, setAspectRatio] = useState<AspectRatio>(() => loadState('videoAspectRatio', '16:9'));
    const [videoUrl, setVideoUrl] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [loadingMessage, setLoadingMessage] = useState<string>(loadingMessages[0]);
    const [error, setError] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [originalVideo, setOriginalVideo] = useState<Video | null>(null);
    const [extensionPrompt, setExtensionPrompt] = useState<string>('');
    const [isExtending, setIsExtending] = useState<boolean>(false);
    const [isKeySelected, setIsKeySelected] = useState<boolean>(false);
    
    // Persist state to localStorage
    useEffect(() => { saveState('videoMode', mode); }, [mode]);
    useEffect(() => { saveState('videoPrompt', prompt); }, [prompt]);
    useEffect(() => { saveState('videoAspectRatio', aspectRatio); }, [aspectRatio]);

    // Check for Veo API key on component mount and whenever an error occurs
    useEffect(() => {
        const checkKey = async () => {
            if (window.aistudio) {
                const hasKey = await window.aistudio.hasSelectedApiKey();
                setIsKeySelected(hasKey);
            }
        };
        checkKey();
    }, [error]); // Re-check if an error occurs, as the key might have expired.

    useEffect(() => {
        let interval: number;
        if (isLoading) {
            interval = window.setInterval(() => {
                setLoadingMessage(prev => {
                    const currentIndex = loadingMessages.indexOf(prev);
                    const nextIndex = (currentIndex + 1) % loadingMessages.length;
                    return loadingMessages[nextIndex];
                });
            }, 3000);
        }
        return () => clearInterval(interval);
    }, [isLoading]);
    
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
                console.error("Error opening key selection dialog:", e);
                const errorMsg = "Failed to open the API Key selection dialog.";
                logService.add('ERROR', errorMsg);
                setError(errorMsg);
            }
        }
    };

    const handleError = (err: unknown) => {
        const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred.';
         if (errorMessage.includes("select an API Key")) {
            setError("Action required: Please select an API Key to generate videos.");
            setIsKeySelected(false);
        } else if (errorMessage.includes("Requested entity was not found") || errorMessage.includes("404")) {
            setError("Video generation failed (404 Not Found). The selected API Key might be invalid or have expired. Please select a key again.");
            setIsKeySelected(false);
        } else {
            setError(errorMessage);
        }
        // Error is already logged in geminiService
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            logService.add('DEBUG', `User selected image for video generation: ${file.name}`);
            setImageFile(file);
            const reader = new FileReader();
            reader.onloadend = () => {
                setImagePreview(reader.result as string);
            };
            reader.readAsDataURL(file);
        }
    };

    const handleGenerate = async () => {
        if (!isKeySelected) {
            const errorMsg = "Please select an API Key before generating a video.";
            logService.add('WARN', `Video generation validation failed: ${errorMsg}`);
            setError(errorMsg);
            return;
        }
        if (mode === 'image' && !imageFile) {
            const errorMsg = 'Please upload an image.';
            logService.add('WARN', `Video generation validation failed: ${errorMsg}`);
            setError(errorMsg);
            return;
        }
        if (!prompt && mode === 'text') {
            const errorMsg = 'Please enter a prompt';
            logService.add('WARN', `Video generation validation failed: ${errorMsg}`);
            setError(errorMsg);
            return;
        }
        
        logService.add('INFO', `User initiated video generation (mode: ${mode}).`);
        setIsLoading(true);
        setError(null);
        setVideoUrl(null);
        setOriginalVideo(null);
        setLoadingMessage(loadingMessages[0]);
        
        try {
            let generatedVideoUrl: string;
            if (mode === 'image' && imageFile) {
                const base64Image = await fileToBase64(imageFile);
                generatedVideoUrl = await generateVideoFromImage(prompt, { data: base64Image, mimeType: imageFile.type }, aspectRatio);
            } else {
                generatedVideoUrl = await generateVideoFromPrompt(prompt, aspectRatio);
            }
            setVideoUrl(generatedVideoUrl);
        } catch (err) {
            handleError(err);
        } finally {
            setIsLoading(false);
        }
    };
    
    const handleExtend = async () => {
        if (!originalVideo || !extensionPrompt) {
            const errorMsg = "Cannot extend video. Original video data or new prompt is missing.";
            logService.add('WARN', `Video extension validation failed: ${errorMsg}`);
            setError(errorMsg);
            return;
        }
        logService.add('INFO', 'User initiated video extension.');
        setIsExtending(true);
        setError(null);
        try {
            const extendedVideoUrl = await extendVideo(extensionPrompt, originalVideo);
            setVideoUrl(extendedVideoUrl); // Replace the current video with the extended one
        } catch (err) {
            handleError(err);
        } finally {
            setIsExtending(false);
        }
    };

    const renderApiKeyPrompt = () => (
        <div className="bg-yellow-900/50 border border-yellow-600 text-yellow-200 p-6 rounded-xl text-center space-y-4">
            <h2 className="text-xl font-bold">API Key Required for Veo</h2>
            <p>To generate videos, you must select a project-specific API Key. This is a security requirement for the Veo model in this environment.</p>
            <p className="text-sm text-yellow-400">Your API Key in Settings is used for other AI models like Imagen and Chat.</p>
            <button 
                onClick={handleSelectKey}
                className="bg-yellow-500 hover:bg-yellow-600 text-black font-bold py-2 px-6 rounded-lg transition"
            >
                Select API Key
            </button>
        </div>
    );

    return (
        <div>
            <div className="flex items-center space-x-4 mb-2">
                <VideoIcon />
                <h1 className="text-2xl font-bold text-white">Prompt to Video</h1>
            </div>
            <p className="text-gray-400 mb-8">Generate short videos from text or images using Google's Veo model.</p>
            
             {!isKeySelected ? renderApiKeyPrompt() : (
                <div className="space-y-6">
                     {/* Generation Mode */}
                    <div className="bg-gray-800 p-2 rounded-xl border border-gray-700/50 flex space-x-2">
                        <button onClick={() => setMode('text')} className={`flex-1 py-2 px-4 rounded-lg font-semibold transition ${mode === 'text' ? 'bg-indigo-600 text-white' : 'hover:bg-gray-700'}`}>Text-to-Video</button>
                        <button onClick={() => setMode('image')} className={`flex-1 py-2 px-4 rounded-lg font-semibold transition ${mode === 'image' ? 'bg-indigo-600 text-white' : 'hover:bg-gray-700'}`}>Image-to-Video</button>
                    </div>
                    
                    {/* Inputs */}
                    <div className="bg-gray-800 p-6 rounded-xl border border-gray-700/50 space-y-4">
                        {mode === 'image' && (
                            <div>
                                 <label className="block text-sm font-medium text-gray-300 mb-2">Source Image</label>
                                 <div onClick={() => fileInputRef.current?.click()} className="cursor-pointer border-2 border-dashed border-gray-600 hover:border-indigo-500 bg-gray-900/50 rounded-lg p-6 text-center transition">
                                    <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/*" className="hidden" />
                                    {imagePreview ? (
                                        <img src={imagePreview} alt="Preview" className="max-h-40 mx-auto rounded-md" />
                                    ): (
                                        <p className="text-gray-400">Click to upload an image</p>
                                    )}
                                 </div>
                            </div>
                        )}
                        <div>
                            <label htmlFor="prompt" className="block text-sm font-medium text-gray-300 mb-2">Prompt {mode === 'image' && '(optional)'}</label>
                            <textarea id="prompt" rows={3} value={prompt} onChange={e => setPrompt(e.target.value)} className="w-full bg-gray-900/50 rounded-lg px-4 py-2 text-gray-200 border border-gray-700 focus:ring-2 focus:ring-indigo-500 transition" placeholder="e.g., An epic cinematic shot of a dragon flying over a mountain range."/>
                        </div>
                    </div>

                    {/* Config */}
                    <div className="bg-gray-800 p-6 rounded-xl border border-gray-700/50">
                        <label className="block text-sm font-medium text-gray-300 mb-3">Aspect Ratio</label>
                        <div className="flex space-x-3">
                             {(['16:9', '9:16'] as AspectRatio[]).map(ar => (
                                <button key={ar} onClick={() => setAspectRatio(ar)} className={`py-2 px-4 rounded-lg font-semibold text-sm transition ${aspectRatio === ar ? 'bg-indigo-600 text-white' : 'bg-gray-700 hover:bg-gray-600 text-gray-300'}`}>{ar} {ar === '16:9' ? '(Landscape)' : '(Portrait)'}</button>
                             ))}
                        </div>
                    </div>

                    <button onClick={handleGenerate} disabled={isLoading || isExtending} className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-800 disabled:cursor-not-allowed text-white font-bold py-3 px-4 rounded-lg transition flex items-center justify-center">
                        {isLoading ? (
                            <>
                              <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                              <span>{loadingMessage}</span>
                            </>
                        ) : 'Generate Video'}
                    </button>
                </div>
             )}

            {error && <div className="mt-4 text-red-400 bg-red-900/50 p-3 rounded-lg">{error}</div>}

            {videoUrl && (
                <div className="mt-6 bg-gray-800 p-4 rounded-xl border border-gray-700/50 space-y-4">
                    <div>
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-semibold">Result</h3>
                            <button
                                onClick={() => downloadFile(videoUrl, `render-mova-video-${Date.now()}.mp4`)}
                                className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-1.5 px-3 rounded-lg text-sm transition"
                            >
                                <DownloadIcon />
                                Save Video
                            </button>
                        </div>
                        <video src={videoUrl} controls autoPlay loop className="rounded-lg w-full max-w-lg mx-auto" onLoadedData={(e) => {
                            const videoElement = e.currentTarget;
                            fetch(videoElement.src).then(res => res.blob()).then(blob => {
                                fileToBase64(new File([blob], "video.mp4", { type: "video/mp4" })).then(base64 => {
                                    setOriginalVideo({
                                        videoBytes: base64,
                                        mimeType: "video/mp4",
                                        uri: videoElement.src
                                    });
                                })
                            });
                        }}/>
                    </div>
                    {/* Video Extension Feature */}
                     <div className="bg-gray-900/50 p-4 rounded-lg border border-gray-700">
                         <h4 className="font-semibold mb-2">Extend Video (Veo 3.1)</h4>
                         <p className="text-xs text-gray-400 mb-3">Describe what should happen next to extend the video by another 7 seconds.</p>
                         <div className="flex gap-2">
                             <input 
                                 type="text"
                                 value={extensionPrompt}
                                 onChange={(e) => setExtensionPrompt(e.target.value)}
                                 placeholder="e.g., the cat starts dancing"
                                 className="flex-1 bg-gray-800 rounded-lg px-3 py-2 text-gray-200 border border-gray-600 focus:ring-1 focus:ring-indigo-500 text-sm"
                                 disabled={isExtending}
                             />
                             <button onClick={handleExtend} disabled={isExtending || !originalVideo || !extensionPrompt} className="bg-green-600 hover:bg-green-700 disabled:bg-gray-600 text-white font-semibold py-2 px-4 rounded-lg transition text-sm">
                                 {isExtending ? 'Extending...' : 'Extend'}
                             </button>
                         </div>
                     </div>
                </div>
            )}
        </div>
    );
};

export default PromptToVideoView;
