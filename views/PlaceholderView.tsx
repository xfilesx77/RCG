
import React from 'react';

interface PlaceholderViewProps {
    title: string;
}

const PlaceholderView: React.FC<PlaceholderViewProps> = ({ title }) => {
    return (
        <div className="flex flex-col items-center justify-center text-center text-gray-500 h-full">
            <h1 className="text-3xl font-bold text-gray-400">{title}</h1>
            <p className="mt-2">This feature is not yet implemented.</p>
        </div>
    );
};

export default PlaceholderView;
