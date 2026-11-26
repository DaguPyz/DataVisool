/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {DesignerSceneChangeStep, DesignerSceneChangeTarget} from '@datavisool/sdk/plugin/contracts/designerBlueprint';

export function oppositeChangeTarget(target: DesignerSceneChangeTarget): DesignerSceneChangeTarget {
    return target === 'before' ? 'after' : 'before';
}

export type ApplySceneChangeStep = (step: DesignerSceneChangeStep, target: DesignerSceneChangeTarget, allowPaused: boolean) => boolean;

/** A failed step leaves itself unchanged. Restore the completed steps in reverse order. */
export function applySceneChangeSteps(
    steps: readonly DesignerSceneChangeStep[], target: DesignerSceneChangeTarget, apply: ApplySceneChangeStep, allowPaused = false,
): boolean {
    if (!steps.length) return false;
    const ordered = target === 'before' ? [...steps].reverse() : steps;
    const applied: DesignerSceneChangeStep[] = [];
    const errors: unknown[] = [];
    try {
        for (const step of ordered) {
            if (!apply(step, target, allowPaused)) break;
            applied.push(step);
        }
        if (applied.length === ordered.length) return true;
    } catch (error) {
        errors.push(error);
    }
    const restoreTarget = oppositeChangeTarget(target);
    for (const step of applied.reverse()) {
        try {
            if (!apply(step, restoreTarget, true)) throw new Error('场景变更拒绝恢复。');
        } catch (error) {
            errors.push(error);
        }
    }
    if (errors.length === 1) throw errors[0];
    if (errors.length) throw new AggregateError(errors, '应用场景变更失败。');
    return false;
}
