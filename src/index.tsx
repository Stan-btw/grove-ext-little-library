import React from 'react';
import { defineExtension, type GroveExtensionModule } from '@grove/sdk';
import { LittleLibraryWindowView } from './little-library/LittleLibraryWindowView';
import { libraryTools } from './little-library/agent/library';

const ext: GroveExtensionModule & Record<string, unknown> = {
  id: 'little-library',
  DashboardView: () => <LittleLibraryWindowView />,
  windows: {
    'little-library': () => <LittleLibraryWindowView />,
  },
  tools: libraryTools,
};

export default defineExtension(ext);
