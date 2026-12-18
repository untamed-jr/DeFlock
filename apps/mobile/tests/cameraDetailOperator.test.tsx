import { describe, expect, it, jest } from '@jest/globals';
import { decodeDataset, encodeDataset } from '@sightroute/core';
import { render, screen } from '@testing-library/react-native';

import { CameraDetail } from '../src/map/CameraDetailSheet';
import { mapStrings } from '../src/i18n/map';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@gorhom/bottom-sheet', () => ({
  __esModule: true,
  ...jest.requireActual<object>('@gorhom/bottom-sheet/mock'),
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);

describe('CameraDetail operator row', () => {
  it('shows the operator of a camera that went through the dataset codec', async () => {
    const { cameras } = decodeDataset(
      encodeDataset(
        [{ id: 'osm-n1', lat: 33.7, lon: -84.4, type: 'alpr', operator: 'Atlanta Police' }],
        '2026-12-18T00:00:00.000Z',
      ),
    );
    const camera = cameras[0];
    if (!camera) throw new Error('camera missing');
    await render(<CameraDetail camera={camera} onClose={() => undefined} />);
    expect(screen.getByLabelText(`${mapStrings.detail.operator}: Atlanta Police`)).toBeTruthy();
  });

  it('shows no operator row when the camera has none', async () => {
    await render(
      <CameraDetail
        camera={{ id: 'osm-n2', lat: 1, lon: 2, type: 'speed' }}
        onClose={() => undefined}
      />,
    );
    expect(screen.queryByLabelText(new RegExp(`^${mapStrings.detail.operator}:`))).toBeNull();
  });
});
