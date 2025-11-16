import React, { useState, useCallback, useRef, useEffect } from 'react';
import { analyzeImageWithPrompt } from '../services/geminiService';
import { fileToBase64 } from '../utils/fileUtils';
import { DocumentScannerIcon } from '../components/icons/Icons';
import { saveState, loadState } from '../services/configService';
import logService from '../services/logService';

const AnalyzeImageView: React.FC = () => {
    const [prompt, setPrompt] = useState<string>(() => loadState('analyzeImagePrompt', 'What is in this image? Describe it in detail.'));
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [imagePreview, setImagePreview] = useState<string | null>(null);
    const [analysis, setAnalysis] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        saveState('analyzeImagePrompt', prompt);
    }, [prompt]);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            logService.add('DEBUG', `User selected image for analysis: ${file.name}`);
            setImageFile(file);
            const reader = new FileReader();
            reader.onloadend = () => {
                setImagePreview(reader.result as string);
            };
            reader.readAsDataURL(file);
        }
    };
    
    const handleAnalyze = useCallback(async () => {
        if (!imageFile) {
            const errorMsg = 'Please upload an image to analyze.';
            logService.add('WARN', `Image analysis validation failed: ${errorMsg}`);
            setError(errorMsg);
            return;
        }
        if (!prompt) {
            const errorMsg = 'Please enter a prompt or question about the image.';
            logService.add('WARN', `Image analysis validation failed: ${errorMsg}`);
            setError(errorMsg);
            return;
        }
        
        logService.add('INFO', 'User initiated image analysis.');
        setIsLoading(true);
        setError(null);
        setAnalysis(null);

        try {
            const base64Image = await fileToBase64(imageFile);
            const result = await analyzeImageWithPrompt(prompt, { data: base64Image, mimeType: imageFile.type });
            setAnalysis(result);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'An unknown error occurred.');
            // Error logged in geminiService
        } finally {
            setIsLoading(false);
        }
    }, [prompt, imageFile]);

    return (
        <div>
            <div className="flex items-center space-x-4 mb-2">
                <DocumentScannerIcon />
                <h1 className="text-2xl font-bold text-white">Analyze Image</h1>
            </div>
            <p className="text-gray-400 mb-8">Upload an image and ask Gemini anything about it.</p>
            
            <div className="grid md:grid-cols-2 gap-6">
                <div className="space-y-6">
                    <div className="bg-gray-800 p-6 rounded-xl border border-gray-700/50">
                        <label className="block text-sm font-medium text-gray-300 mb-2">Image</label>
                        <div onClick={() => fileInputRef.current?.click()} className="cursor-pointer border-2 border-dashed border-gray-600 hover:border-indigo-500 bg-gray-900/50 rounded-lg p-6 text-center transition min-h-[150px] flex items-center justify-center">
                            <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/*" className="hidden" />
                            {imagePreview ? (
                                <img src={imagePreview} alt="Preview" className="max-h-48 mx-auto rounded-md" />
                            ) : (
                                <p className="text-gray-400">Click to upload an image</p>
                            )}
                        </div>
                    </div>
                    
                     <div className="bg-gray-800 p-6 rounded-xl border border-gray-700/50">
                        <label htmlFor="prompt" className="block text-sm font-medium text-gray-300 mb-2">Question / Prompt</label>
                        <textarea id="prompt" rows={3} value={prompt} onChange={(e) => setPrompt(e.target.value)} className="w-full bg-gray-900/50 rounded-lg px-4 py-2 text-gray-200 border border-gray-700 focus:ring-2 focus:ring-indigo-500 transition" placeholder="e.g., What is the breed of this dog?"/>
                    </div>

                    <button onClick={handleAnalyze} disabled={isLoading || !imageFile} className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-800/50 disabled:cursor-not-allowed text-white font-bold py-3 px-4 rounded-lg transition flex items-center justify-center">
                        {isLoading ? 'Analyzing...' : 'Analyze Image'}
                    </button>
                    {error && <div className="text-red-400 bg-red-900/50 p-3 rounded-lg">{error}</div>}
                </div>
                
                <div className="bg-gray-800 p-6 rounded-xl border border-gray-700/50">
                    <h3 className="text-lg font-semibold mb-4 text-white">Analysis Result</h3>
                    {isLoading ? (
                         <div className="flex items-center justify-center h-full">
                           <div className="animate-pulse space-y-3 w-full">
                               <div className="h-4 bg-gray-700 rounded w-3/4"></div>
                               <div className="h-4 bg-gray-700 rounded w-full"></div>
                               <div className="h-4 bg-gray-700 rounded w-5/6"></div>
                           </div>
                         </div>
                    ) : analysis ? (
                        <div className="prose prose-invert prose-sm text-gray-300 whitespace-pre-wrap">{analysis}</div>
                    ) : (
                        <div className="flex items-center justify-center h-full text-gray-500">
                           <p>Analysis will appear here.</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default AnalyzeImageView;
