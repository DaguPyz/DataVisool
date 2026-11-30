/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {beforeEach, describe, expect, it, vi} from "vitest";
import {render, waitFor} from "@testing-library/react";
import LoopContainer from "@/plugins/loop-container/LoopContainer.tsx";
import ScreenReferenceComponent from "@/plugins/screen-reference/ScreenReferenceComponent.tsx";
import GlobalFilterConfigImpl from "@/plugins/editor-global-filter/GlobalFilterConfigImpl.tsx";
import {EditorWorkspaceContext} from '@/shared/designer/EditorWorkspaceContext.ts';
import {DesignerMode} from "@datavisool/sdk/types";
import {fixtureGlobalMessage, GlobalMessageFixture} from './support/globalMessageFixture.tsx';

const filterStyle = {
    filter: "blur(2px) brightness(1.2) contrast(0.8) opacity(0.9) saturate(1.5) hue-rotate(45deg)"
};

const canvas = {
    readSize: () => ({width: 320, height: 180}),
    readFilterStyle: () => filterStyle,
    render: () => null,
};

vi.mock("@datavisool/ui", () => ({
    Button: ({children}: {children: React.ReactNode}) => children,
    Dialog: ({children}: {children: React.ReactNode}) => children,
    Loading: () => null,
    Slider: () => null,
    Switch: () => null,
    globalMessage: {messageApi: {error: vi.fn()}}
}));

describe("global filter rendering", () => {
    beforeEach(() => {
        (window as any).DATAVISOOL_ENV = {
            mode: DesignerMode.EDIT,
            currentManager: {
                globalFilterManger: {
                    config: {
                        enable: true,
                        blur: 2,
                        brightness: 1.2,
                        contrast: 0.8,
                        opacity: 0.9,
                        saturate: 1.5,
                        hueRotate: 45
                    },
                    getFilterStyle: vi.fn(() => filterStyle),
                    updateConfig: vi.fn()
                }
            }
        };
    });

    it("applies the nested manager filter to every loop canvas", () => {
        const {container} = render(
            <LoopContainer
                canvas={{...canvas, watchItemLoads: () => () => {}} as never}
                base={{id: "loop", type: "LoopContainer"} as any}
                data={{value: [{id: 1}, {id: 2}]} as any}
            />
        );

        const loopItems = container.querySelectorAll<HTMLElement>(".loop-item");
        expect(loopItems).toHaveLength(2);
        loopItems.forEach((item) => {
            expect(item.style.filter).toBe(filterStyle.filter);
        });
    });

    it("applies the referenced project filter to the embedded canvas", async () => {
        (window as any).DATAVISOOL_ENV.mode = DesignerMode.PREVIEW;
        const {container} = render(
            <ScreenReferenceComponent
                openCanvas={async () => canvas} messages={fixtureGlobalMessage}
                base={{id: "reference", type: "ScreenReference"} as any}
                style={{screenId: "screen-1"}}
            />, {wrapper: GlobalMessageFixture}
        );

        await waitFor(() => {
            const filteredCanvas = Array.from(container.querySelectorAll<HTMLElement>("div"))
                .find((element) => element.style.filter === filterStyle.filter);
            expect(filteredCanvas).toBeDefined();
        });
    });

    it("applies the current filter to the dialog preview image", () => {
        const scene = {
            version: 1,
            readFilterConfig: () => window.DATAVISOOL_ENV.currentManager.globalFilterManger.config,
            updateFilterConfig: () => true,
        };
        const {container} = render(<EditorWorkspaceContext.Provider value={{readScene: () => scene} as any}>
            <GlobalFilterConfigImpl onClose={vi.fn()} canEdit={() => true}/>
        </EditorWorkspaceContext.Provider>);

        const preview = container.querySelector<HTMLImageElement>(".global-filter-visual img");
        expect(preview?.style.filter).toBe(filterStyle.filter);
    });
});
