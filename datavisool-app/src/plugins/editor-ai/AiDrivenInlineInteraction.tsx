/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {IconCheck, IconX} from "@datavisool/icons";
import {Button, TextArea} from "@datavisool/ui";
import {useState} from "react";
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {
    IAiDrivenInlineInteraction,
    IAiDrivenInlineInteractionCompletion,
} from "./AiDrivenProgressTerminalStore.ts";

interface AiDrivenInlineInteractionProps {
    interaction: IAiDrivenInlineInteraction;
    onComplete: (completion: IAiDrivenInlineInteractionCompletion) => void;
}

const AiDrivenInlineInteraction = ({interaction, onComplete}: AiDrivenInlineInteractionProps) => {
    if (interaction.kind === "approval") return <section className="aw-approval">
        <strong>{interaction.title}</strong><pre>{interaction.message}</pre>
        <button onClick={() => onComplete({action:"cancel"})}>拒绝</button>
        <button className="aw-primary" onClick={() => onComplete({action:"submit"})}>批准本次操作</button>
    </section>;
    if (interaction.kind === "userInput")
        return <UserInputInteraction interaction={interaction} onComplete={onComplete}/>;
    if (interaction.kind === "preview")
        return <PreviewInteraction interaction={interaction} onComplete={onComplete}/>;
    return <ComponentSelectionInteraction interaction={interaction} onComplete={onComplete}/>;
};

const UserInputInteraction = ({interaction, onComplete}: AiDrivenInlineInteractionProps & {
    interaction: Extract<IAiDrivenInlineInteraction, {kind: "userInput"}>;
}) => {
    const uiTranslate = useDataVisoolUITranslate();
    const [answers, setAnswers] = useState<Record<string, string>>({});
    const [otherIds, setOtherIds] = useState<Record<string, boolean>>({});
    const update = (id: string, value: string, other: boolean) => {
        setAnswers((current) => ({...current, [id]: value.slice(0, 2_000)}));
        setOtherIds((current) => ({...current, [id]: other}));
    };
    const complete = interaction.questions.every((question) => Boolean(answers[question.id]?.trim()));
    return (
        <section className="ai-driven-inline-interaction" aria-label={interaction.title}>
            <InteractionHeading title={interaction.title} message=""/>
            {interaction.questions.map((question) => (
                <fieldset key={question.id} className="ai-driven-inline-question">
                    <legend><strong>{question.header}</strong> · {question.question}</legend>
                    <div className="ai-driven-inline-candidates">
                        {question.options.map((option) => (
                            <label key={option.label} className="ai-driven-inline-candidate">
                                <input type="radio" name={`${interaction.id}-${question.id}`}
                                       checked={answers[question.id] === option.label && !otherIds[question.id]}
                                       onChange={() => update(question.id, option.label, false)}/>
                                <span><strong>{option.label}</strong><small>{option.description}</small></span>
                            </label>
                        ))}
                        <label className="ai-driven-inline-candidate">
                            <input type="radio" name={`${interaction.id}-${question.id}`}
                                   checked={Boolean(otherIds[question.id])}
                                   onChange={() => update(question.id, "", true)}/>
                            <span><strong>{uiTranslate("其他")}</strong></span>
                        </label>
                        {otherIds[question.id] && <TextArea rows={2} autoFocus value={answers[question.id] ?? ""}
                            placeholder={uiTranslate("请输入自定义答案")} onChange={(value) => update(question.id, value.trim(), true)}/>}
                    </div>
                </fieldset>
            ))}
            <InteractionActions onCancel={() => onComplete({action: "cancel"})}
                                onSubmit={() => onComplete({
                                    action: "submit",
                                    data: {answers: Object.fromEntries(Object.entries(answers).map(([id, value]) => [id, {answers: [value]}]))},
                                })}
                                submitDisabled={!complete}
                                submitText={uiTranslate("提交选择")}/>
        </section>
    );
};

const PreviewInteraction = ({interaction, onComplete}: AiDrivenInlineInteractionProps & {
    interaction: Extract<IAiDrivenInlineInteraction, {kind: "preview"}>;
}) => {
    const uiTranslate = useDataVisoolUITranslate();
    return <section className="ai-driven-inline-interaction" aria-label={interaction.title}>
        <InteractionHeading title={interaction.title} message={interaction.message}/>
        <div className="ai-driven-inline-preview-summary">
            <span>{uiTranslate("临时预览")}</span>
            <strong>{uiTranslate("{count} 个图层", {count: interaction.layerCount})}</strong>
        </div>
        <InteractionActions onCancel={() => onComplete({
                                action: "submit",
                                data: {confirmed: false, draftId: interaction.draftId},
                            })}
                            onSubmit={() => onComplete({
                                action: "submit",
                                data: {confirmed: true, draftId: interaction.draftId},
                            })}
                            cancelText={uiTranslate("返回调整")}
                            submitText={uiTranslate("确认使用")}/>
    </section>;
};

const ComponentSelectionInteraction = ({interaction, onComplete}: AiDrivenInlineInteractionProps & {
    interaction: Extract<IAiDrivenInlineInteraction, {kind: "componentSelection"}>;
}) => {
    const uiTranslate = useDataVisoolUITranslate();
    const [selected, setSelected] = useState(interaction.initialSelected);
    const toggle = (componentType: string) => {
        const checked = selected.includes(componentType);
        if (checked && selected.length <= interaction.minSelected)
            return;
        if (!checked && selected.length >= interaction.maxSelected)
            return;
        setSelected(checked
            ? selected.filter((value) => value !== componentType)
            : [...selected, componentType]);
    };
    const selectionValid = selected.length >= interaction.minSelected && selected.length <= interaction.maxSelected;

    return (
        <section className="ai-driven-inline-interaction" aria-label={interaction.title}>
            <InteractionHeading title={interaction.title} message={interaction.message}/>
            <div className="ai-driven-inline-selection-meta">
                {uiTranslate("请选择")} {interaction.minSelected}–{interaction.maxSelected} {uiTranslate("个组件")}
                <span>{uiTranslate("已选 {count}", {count: selected.length})}</span>
            </div>
            <div className="ai-driven-inline-candidates">
                {interaction.candidates.map((candidate) => {
                    const checked = selected.includes(candidate.componentType);
                    const disabled = checked
                        ? selected.length <= interaction.minSelected
                        : selected.length >= interaction.maxSelected;
                    return (
                        <label key={candidate.componentType}
                               className={`ai-driven-inline-candidate ${checked ? "is-selected" : ""}`}>
                            <input type="checkbox"
                                   checked={checked}
                                   disabled={disabled}
                                   onChange={() => toggle(candidate.componentType)}/>
                            <span>
                                <strong>{candidate.displayName}</strong>
                                {candidate.description && <small>{candidate.description}</small>}
                            </span>
                        </label>
                    );
                })}
            </div>
            <InteractionActions onCancel={() => onComplete({
                                    action: "submit",
                                    data: {confirmed: false, selectedComponentTypes: []},
                                })}
                                onSubmit={() => onComplete({
                                    action: "submit",
                                    data: {confirmed: true, selectedComponentTypes: selected},
                                })}
                                submitDisabled={!selectionValid}
                                submitText={uiTranslate("确认选择")}/>
        </section>
    );
};

const InteractionHeading = ({title, message}: {title: string; message: string}) => {
    return <header className="ai-driven-inline-interaction-heading">
        <span className="ai-driven-inline-interaction-indicator" aria-hidden="true"/>
        <div>
            <strong>{title}</strong>
            {message && <p>{message}</p>}
        </div>
    </header>;
};

const InteractionActions = ({onCancel, onSubmit, cancelText, submitText, submitDisabled = false}: {
    onCancel: () => void;
    onSubmit: () => void;
    cancelText?: string;
    submitText: string;
    submitDisabled?: boolean;
}) => {
    const uiTranslate = useDataVisoolUITranslate();
    return <div className="ai-driven-inline-actions">
        <Button type="text"
                size="sm"
                icon={<IconX size={13}/>}
                onClick={onCancel}>
            {cancelText ?? uiTranslate("取消")}
        </Button>
        <Button type="primary"
                size="sm"
                disabled={submitDisabled}
                icon={<IconCheck size={13}/>}
                onClick={onSubmit}>
            {submitText}
        </Button>
    </div>;
};

export default AiDrivenInlineInteraction;
