import React, { useState, useCallback, useRef, useEffect } from 'react';
import { generateImageFromImages } from '../services/geminiService';
import { fileToBase64, downloadFile } from '../utils/fileUtils';
import { PhotoStackIcon, ImageIcon, DownloadIcon, UserCircleIcon, SparklesIcon, CubeIcon, EyeIcon } from '../components/icons/Icons';
import { saveState, loadState } from '../services/configService';
import logService from '../services/logService';

const MAX_REFERENCE_IMAGES = 5;

type AspectRatio = "1:1" | "16:9" | "9:16" | "4:3" | "3:4";

interface ImageFile {
    file: File;
    preview: string;
}

const ImageFromImageView: React.FC = () => {
    const [prompt, setPrompt] = useState<string>(() => loadState('imageFromImagePrompt', 'A photorealistic portrait in a fantasy forest setting, golden hour lighting.'));
    const [aspectRatio, setAspectRatio] = useState<AspectRatio>(() => loadState('imageFromImageAspectRatio', '1:1'));
    const [characterFile, setCharacterFile] = useState<ImageFile | null>(null);
    const [referenceFiles, setReferenceFiles] = useState<ImageFile[]>([]);
    const [generatedImage, setGeneratedImage] = useState<string | null>(null);
    const [angleImages, setAngleImages] = useState<string[]>([]);
    const [closeUpImages, setCloseUpImages] = useState<string[]>([]);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [isGeneratingAngles, setIsGeneratingAngles] = useState<boolean>(false);
    const [isGeneratingCloseUps, setIsGeneratingCloseUps] = useState<boolean>(false);
    const [isCombining, setIsCombining] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const [modalImage, setModalImage] = useState<string | null>(null);
    const characterFileInputRef = useRef<HTMLInputElement>(null);
    const referenceFileInputRef = useRef<HTMLInputElement>(null);

    const aspectRatios: AspectRatio[] = ["1:1", "16:9", "9:16", "4:3", "3:4"];

    useEffect(() => {
        saveState('imageFromImagePrompt', prompt);
    }, [prompt]);

    useEffect(() => {
        saveState('imageFromImageAspectRatio', aspectRatio);
    }, [aspectRatio]);

    const handleCharacterFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            logService.add('DEBUG', `User uploaded character image: ${file.name}`);
            setCharacterFile({
                file,
                preview: URL.createObjectURL(file)
            });
        }
    };

    const handleReferenceFilesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files) return;

        const newFiles = Array.from(files).slice(0, MAX_REFERENCE_IMAGES - referenceFiles.length);
        
        if (newFiles.length === 0 && files.length > 0) {
            const errorMsg = `You can only upload a maximum of ${MAX_REFERENCE_IMAGES} reference images.`;
            logService.add('WARN', errorMsg);
            setError(errorMsg);
            return;
        } else {
            setError(null);
        }

        const newImageFiles: ImageFile[] = newFiles.map((file: File) => ({
            file,
            preview: URL.createObjectURL(file)
        }));
        logService.add('DEBUG', `User uploaded ${newImageFiles.length} reference images.`);
        setReferenceFiles(prev => [...prev, ...newImageFiles]);
    };

    const handleRemoveReferenceImage = (index: number) => {
        logService.add('DEBUG', `User removed reference image at index ${index}.`);
        setReferenceFiles(prev => prev.filter((_, i) => i !== index));
    };
    
    const handleGenerate = useCallback(async () => {
        if (!characterFile) {
            const errorMsg = 'Please upload a character image.';
            logService.add('WARN', `Image From Image validation failed: ${errorMsg}`);
            setError(errorMsg);
            return;
        }
        if (!prompt) {
            const errorMsg = 'Please enter a prompt to guide the generation.';
            logService.add('WARN', `Image From Image validation failed: ${errorMsg}`);
            setError(errorMsg);
            return;
        }

        logService.add('INFO', 'User initiated "Generate Image & Photoshoot".');
        setIsLoading(true);
        setError(null);
        setGeneratedImage(null);
        setAngleImages([]);
        setCloseUpImages([]);
        setIsGeneratingAngles(false);
        setIsGeneratingCloseUps(false);
        setIsCombining(false);

        try {
            const characterPayload = {
                data: await fileToBase64(characterFile.file),
                mimeType: characterFile.file.type,
            };
            const referencePayloads = await Promise.all(
                referenceFiles.map(async (imageFile) => ({
                    data: await fileToBase64(imageFile.file),
                    mimeType: imageFile.file.type,
                }))
            );

            const allImagePayloads = [characterPayload, ...referencePayloads];
            const mainPrompt = `IMPORTANT: The final output image MUST have an aspect ratio of exactly ${aspectRatio}. This is a strict requirement. The primary subject is the character from the first uploaded image. Use the other images for style/environment inspiration. User prompt: ${prompt}. The final image must conform to the ${aspectRatio} aspect ratio. --no text, watermark, signature`;
            
            const result = await generateImageFromImages(mainPrompt, allImagePayloads);
            setGeneratedImage(result);

            setIsGeneratingAngles(true);
            const anglePrompts = [
                'Extreme high-angle shot, as if taken from a drone', 'Dynamic low-angle shot, looking up at the character',
                'Waist-up medium shot, character looking directly at the camera', 'Full body shot, centered, showing the character from head to toe',
                'Dramatic close-up portrait focusing on the facial expression', 'Side profile view, character looking off-camera',
                'Over-the-shoulder shot from behind', 'Dutch angle shot, with the camera tilted for a dramatic effect',
                'Dynamic action pose, capturing the character mid-movement', 'Candid shot, character interacting with the environment'
            ];

            const parts = result.split(';base64,');
            const mimeType = parts[0].split(':')[1];
            const base64Data = parts[1];
            const generatedImagePayload = { data: base64Data, mimeType };

            const generatedAngleImages: string[] = [];
            for (const anglePrompt of anglePrompts) {
                try {
                    const fullAnglePrompt = `IMPORTANT: The final output image MUST have an aspect ratio of exactly ${aspectRatio}. This is a strict requirement. ${anglePrompt} of the character in this image. Maintain the same style and character consistency. The final image must conform to the ${aspectRatio} aspect ratio. --no text, watermark, signature`;
                    const angleResult = await generateImageFromImages(fullAnglePrompt, [generatedImagePayload]);
                    generatedAngleImages.push(angleResult);
                    setAngleImages([...generatedAngleImages]);
                } catch (loopError) {
                    const errorMsg = loopError instanceof Error ? loopError.message : 'Unknown error';
                    logService.add('ERROR', `Failed to generate angle for prompt: "${anglePrompt}". Reason: ${errorMsg}`);
                }
            }

        } catch (err) {
            setError(err instanceof Error ? err.message : 'An unknown error occurred.');
            // Error logged in geminiService
        } finally {
            setIsLoading(false);
            setIsGeneratingAngles(false);
        }
    }, [prompt, characterFile, referenceFiles, aspectRatio]);

    const handleCombineImages = useCallback(async () => {
        if (!characterFile) {
            const errorMsg = 'Please upload a character image.';
            logService.add('WARN', `Combine Images validation failed: ${errorMsg}`);
            setError(errorMsg);
            return;
        }
        if (referenceFiles.length === 0) {
            const errorMsg = 'Please upload at least one product/reference image to combine.';
            logService.add('WARN', `Combine Images validation failed: ${errorMsg}`);
            setError(errorMsg);
            return;
        }

        logService.add('INFO', 'User initiated "Combine Character with Product(s)".');
        setIsCombining(true);
        setError(null);
        setGeneratedImage(null);
        setAngleImages([]);
        setCloseUpImages([]);
        setIsGeneratingAngles(false);
        setIsGeneratingCloseUps(false);
        setIsLoading(false);

        try {
            const characterPayload = { data: await fileToBase64(characterFile.file), mimeType: characterFile.file.type };
            const referencePayloads = await Promise.all(referenceFiles.map(async (imageFile) => ({ data: await fileToBase64(imageFile.file), mimeType: imageFile.file.type })));
            const allImagePayloads = [characterPayload, ...referencePayloads];
            const combinePrompt = `IMPORTANT: The final output image MUST have an aspect ratio of exactly ${aspectRatio}. This is a strict requirement. Combine the character from the first image with the product(s) from the other reference images. The character should be holding, using, or interacting with the product(s) in a photorealistic way. Maintain the character's appearance. The final image should look like a commercial advertisement. The final image must conform to the ${aspectRatio} aspect ratio. --no text, watermark, signature`;
            
            const result = await generateImageFromImages(combinePrompt, allImagePayloads);
            setGeneratedImage(result);
            
            const parts = result.split(';base64,');
            const mimeType = parts[0].split(':')[1];
            const base64Data = parts[1];
            const generatedImagePayload = { data: base64Data, mimeType };

            setIsGeneratingAngles(true);
            const anglePrompts = [
                'Extreme high-angle shot, as if taken from a drone', 'Dynamic low-angle shot, looking up at the character',
                'Waist-up medium shot, character looking directly at the camera', 'Full body shot, centered, showing the character from head to toe',
                'Dramatic close-up portrait focusing on the facial expression', 'Side profile view, character looking off-camera'
            ];
            const generatedAngleImages: string[] = [];
            for (const anglePrompt of anglePrompts) {
                try {
                    const fullAnglePrompt = `IMPORTANT: The final output image MUST have an aspect ratio of exactly ${aspectRatio}. This is a strict requirement. ${anglePrompt} of the character with the product in this image. Maintain the same style, character, and product consistency. The final image must conform to the ${aspectRatio} aspect ratio. --no text, watermark, signature`;
                    const angleResult = await generateImageFromImages(fullAnglePrompt, [generatedImagePayload]);
                    generatedAngleImages.push(angleResult);
                    setAngleImages([...generatedAngleImages]);
                } catch (loopError) {
                    const errorMsg = loopError instanceof Error ? loopError.message : 'Unknown error';
                    logService.add('ERROR', `Failed to generate angle (combine mode) for prompt: "${anglePrompt}". Reason: ${errorMsg}`);
                }
            }
            setIsGeneratingAngles(false);

            setIsGeneratingCloseUps(true);
            const closeUpPrompts = [
                `Extreme close-up, macro shot of the product being held or used by the character, focusing on fine details and textures.`,
                `Detailed shot of the product's logo, brand name, or a unique design element.`,
                `An artistic close-up showing the character's hand interacting with a specific feature of the product.`,
                `Close-up from a dynamic angle, highlighting the product's material, finish, and craftsmanship.`,
                `A shallow depth-of-field shot focusing on a key part of the product, with the character blurred in the background.`
            ];
            const generatedCloseUpImages: string[] = [];
            for (const closeUpPrompt of closeUpPrompts) {
                 try {
                    const fullCloseUpPrompt = `IMPORTANT: The final output image MUST have an aspect ratio of exactly ${aspectRatio}. This is a strict requirement. ${closeUpPrompt} Match the style, lighting, and quality of the main image. The final image must conform to the ${aspectRatio} aspect ratio. --no text, watermark, signature`;
                    const closeUpResult = await generateImageFromImages(fullCloseUpPrompt, [generatedImagePayload]);
                    generatedCloseUpImages.push(closeUpResult);
                    setCloseUpImages([...generatedCloseUpImages]);
                 } catch (loopError) {
                    const errorMsg = loopError instanceof Error ? loopError.message : 'Unknown error';
                    logService.add('ERROR', `Failed to generate close-up for prompt: "${closeUpPrompt}". Reason: ${errorMsg}`);
                 }
            }
            setIsGeneratingCloseUps(false);

        } catch (err) {
            setError(err instanceof Error ? err.message : 'An unknown error occurred during combination.');
        } finally {
            setIsCombining(false);
            setIsGeneratingAngles(false);
            setIsGeneratingCloseUps(false);
        }
    }, [characterFile, referenceFiles, aspectRatio]);

    const anyLoading = isLoading || isGeneratingAngles || isCombining || isGeneratingCloseUps;

    const ThumbnailGrid: React.FC<{images: string[], titlePrefix: string}> = ({images, titlePrefix}) => (
         <div className="grid grid-cols-5 gap-2">
            {images.map((src, index) => (
                <div key={index} className="relative group aspect-square">
                    <img src={src} alt={`${titlePrefix} ${index + 1}`} className="w-full h-full object-cover rounded-md" />
                    <div className="absolute inset-0 bg-black/60 flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button onClick={() => setModalImage(src)} className="p-2 bg-gray-700/80 rounded-full text-white hover:bg-gray-600 transition" title="View">
                            <EyeIcon />
                        </button>
                        <button onClick={() => downloadFile(src, `${titlePrefix.toLowerCase()}-${index+1}.png`)} className="p-2 bg-gray-700/80 rounded-full text-white hover:bg-gray-600 transition" title="Download">
                            <DownloadIcon />
                        </button>
                    </div>
                </div>
            ))}
        </div>
    );

    return (
        <div>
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
                <PhotoStackIcon />
                <h1 className="text-2xl font-bold text-white">Image From Image</h1>
            </div>
            <p className="text-gray-400 mb-8">Generate a new image from a character, reference styles, and a prompt, or combine a character with products.</p>
            
            <div className="grid md:grid-cols-2 gap-6">
                <div className="space-y-6">
                    {/* Character Input */}
                    <div className="bg-gray-800 p-6 rounded-xl border border-gray-700/50">
                        <h2 className="text-lg font-semibold text-white mb-3">Input Character</h2>
                        <p className="text-sm text-gray-400 mb-4">Upload a single image of the character you want to feature.</p>
                        <div className="flex flex-col sm:flex-row gap-4 items-center">
                            <div onClick={() => characterFileInputRef.current?.click()} className="w-32 h-32 bg-gray-900/50 rounded-lg border-2 border-dashed border-gray-600 flex items-center justify-center text-center text-gray-400 text-xs cursor-pointer hover:border-indigo-500 transition shrink-0">
                                {characterFile ? <img src={characterFile.preview} alt="character preview" className="w-full h-full object-cover rounded-md" /> : <div className="flex flex-col items-center gap-1"><UserCircleIcon /><span>Click to upload</span></div>}
                            </div>
                            <input type="file" ref={characterFileInputRef} onChange={handleCharacterFileChange} accept="image/*" className="hidden" />
                            <div className="flex-grow flex flex-col gap-2 w-full">
                                <button onClick={() => characterFileInputRef.current?.click()} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2 px-4 rounded-lg transition">{characterFile ? 'Change Character' : 'Upload Character'}</button>
                                {characterFile && <button onClick={() => setCharacterFile(null)} className="w-full bg-gray-600 hover:bg-gray-700 text-white text-sm py-1 px-3 rounded-lg transition">Clear Image</button>}
                            </div>
                        </div>
                    </div>
                    
                    {/* Reference Images */}
                    <div className="bg-gray-800 p-6 rounded-xl border border-gray-700/50">
                        <label className="block text-sm font-medium text-gray-300 mb-2">Reference / Product Images ({referenceFiles.length}/{MAX_REFERENCE_IMAGES})</label>
                        <p className="text-xs text-gray-400 mb-3">Optional images for style inspiration, or upload product images to combine with the character.</p>
                        <div className="grid grid-cols-5 gap-3 mb-3">
                            {referenceFiles.map((img, index) => (
                                <div key={index} className="relative group aspect-square">
                                    <img src={img.preview} alt={`Reference ${index + 1}`} className="w-full h-full object-cover rounded-md" />
                                    <button onClick={() => handleRemoveReferenceImage(index)} className="absolute top-1 right-1 bg-black/60 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition hover:bg-black/80"><svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" /></svg></button>
                                </div>
                            ))}
                        </div>
                        <button onClick={() => referenceFileInputRef.current?.click()} disabled={referenceFiles.length >= MAX_REFERENCE_IMAGES} className="w-full border-2 border-dashed border-gray-600 hover:border-indigo-500 bg-gray-900/50 rounded-lg p-4 text-center text-gray-400 transition disabled:cursor-not-allowed disabled:opacity-50">
                            <input type="file" ref={referenceFileInputRef} onChange={handleReferenceFilesChange} accept="image/*" multiple className="hidden" /> Upload Reference/Product Images
                        </button>
                    </div>
                    
                    {/* Aspect Ratio */}
                    <div className="bg-gray-800 p-6 rounded-xl border border-gray-700/50">
                        <label className="block text-sm font-medium text-gray-300 mb-3">Aspect Ratio</label>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                            {aspectRatios.map(ar => (<button key={ar} onClick={() => setAspectRatio(ar)} className={`py-2 px-4 rounded-lg font-semibold text-sm transition ${aspectRatio === ar ? 'bg-indigo-600 text-white' : 'bg-gray-700 hover:bg-gray-600 text-gray-300'}`}>{ar}</button>))}
                        </div>
                    </div>
                    
                    {/* Prompt */}
                    <div className="bg-gray-800 p-6 rounded-xl border border-gray-700/50">
                        <label htmlFor="prompt" className="block text-sm font-medium text-gray-300 mb-2">Prompt (for Generate & Photoshoot)</label>
                        <textarea id="prompt" rows={3} value={prompt} onChange={(e) => setPrompt(e.target.value)} className="w-full bg-gray-900/50 rounded-lg px-4 py-2 text-gray-200 border border-gray-700 focus:ring-2 focus:ring-indigo-500 transition" placeholder="e.g., A fantasy castle in the style of the first image, with the colors of the second."/>
                    </div>

                    {/* Action Buttons */}
                    <div className="space-y-3">
                        <button onClick={handleGenerate} disabled={anyLoading || !characterFile} className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-800/50 disabled:cursor-not-allowed text-white font-bold py-3 px-4 rounded-lg transition flex items-center justify-center">
                            {isLoading || isGeneratingAngles ? 'Generating...' : 'Generate Image & Photoshoot'}
                        </button>
                         <button onClick={handleCombineImages} disabled={anyLoading || !characterFile || referenceFiles.length === 0} className="w-full bg-green-600 hover:bg-green-700 disabled:bg-green-800/50 disabled:cursor-not-allowed text-white font-bold py-3 px-4 rounded-lg transition flex items-center justify-center gap-2">
                            <SparklesIcon />
                            {isCombining || isGeneratingAngles || isGeneratingCloseUps ? 'Combining...' : 'Combine Character with Product(s)'}
                        </button>
                    </div>
                    {error && <div className="text-red-400 bg-red-900/50 p-3 rounded-lg">{error}</div>}
                </div>
                
                {/* Results Panel */}
                <div className="bg-gray-800 p-4 rounded-xl border border-gray-700/50 flex flex-col space-y-4">
                    <div className="flex justify-between items-center">
                        <h3 className="text-lg font-semibold text-white">Result</h3>
                        {generatedImage && !anyLoading && (<button onClick={() => downloadFile(generatedImage, `render-mova-main-${Date.now()}.png`)} className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-1.5 px-3 rounded-lg text-sm transition"><DownloadIcon />Save</button>)}
                    </div>
                    <div className="flex-grow flex items-center justify-center bg-gray-900/20 rounded-lg min-h-[300px]">
                        {isLoading || isCombining ? (<div className="flex flex-col items-center justify-center text-gray-400"><svg className="animate-spin h-8 w-8 text-white mb-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg><p>{isCombining ? 'Combining images...' : 'Generating main image...'}</p></div>) 
                        : generatedImage ? (<img src={generatedImage} alt="Generated content" className="rounded-lg max-w-full max-h-[400px] object-contain" />) 
                        : (<div className="text-gray-500 text-center p-4"><ImageIcon /><p className="mt-2">Generated image will appear here.</p></div>)}
                    </div>
                    
                    {(isGeneratingAngles || angleImages.length > 0) && (
                        <div className="pt-4 border-t border-gray-700/50">
                            <h4 className="text-md font-semibold text-white mb-3">Photoshoot Angles</h4>
                            {isGeneratingAngles && angleImages.length === 0 ? (<div className="flex flex-col items-center justify-center text-gray-400"><svg className="animate-spin h-6 w-6 text-white mb-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg><p>Generating angles...</p></div>) 
                            : (<ThumbnailGrid images={angleImages} titlePrefix="Angle" />)}
                        </div>
                    )}

                    {(isGeneratingCloseUps || closeUpImages.length > 0) && (
                        <div className="pt-4 border-t border-gray-700/50">
                            <h4 className="text-md font-semibold text-white mb-3 flex items-center gap-2"><CubeIcon />Extreme Close-up Details</h4>
                            {isGeneratingCloseUps && closeUpImages.length === 0 ? (<div className="flex flex-col items-center justify-center text-gray-400"><svg className="animate-spin h-6 w-6 text-white mb-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg><p>Generating close-ups...</p></div>)
                             : (<ThumbnailGrid images={closeUpImages} titlePrefix="CloseUp" />)}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default ImageFromImageView;