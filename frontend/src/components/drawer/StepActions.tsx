'use client';

import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, CirclePause, LockKeyhole } from 'lucide-react';
import type { z } from 'zod';
import { type OrderDetail, type Requirement } from '@/lib/api/types';
import { useCompleteStep, useHoldOrder, useResolveHold, useStartStep } from '@/lib/hooks/use-mes-mutations';
import { completeStepSchema, holdOrderSchema, resumeOrderSchema, reworkOrderSchema, startStepSchema } from '@/lib/schemas/mes-schemas';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectControl } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Field, FormError } from '@/components/ui/forms';
import { amount } from '@/components/ui/mes';

export function StartStep({order}: {order: OrderDetail}) {
  const mutation = useStartStep(order.order_code);
  const free = order.stations.find(station => !station.occupied);
  const {register, handleSubmit, control, formState: {errors}} = useForm({
    resolver: zodResolver(startStepSchema),
    defaultValues: {station_code: free?.code ?? '', operator_id: ''},
  });
  const selected = useWatch({control, name: 'station_code'});
  const occupiedCount = order.stations.filter(station => station.occupied).length;
  const full = !free || occupiedCount >= order.current_step.max_concurrent_capacity;
  const deficits = order.current_execution?.requirements?.filter(row => Number(row.deficit) > 0) ?? [];
  const blocked = full || deficits.length > 0;
  return <section className="action-panel">
    <h3>Start Step &amp; Lock Reservation</h3>
    {blocked && <div className="notice danger" role="status">
      <LockKeyhole size={16} /><div>
        {full && <div>No capacity available at this step. {occupiedCount}/{order.current_step.max_concurrent_capacity} stations occupied.</div>}
        {deficits.map(row => <div key={row.resource_code}>{row.name} needs {amount(row.baseline_quantity, row.unit)}. {amount(row.unreserved_available, row.unit)} available.</div>)}
      </div>
    </div>}
    <form className="form-stack" onSubmit={handleSubmit(values => mutation.mutate(values))}>
      <div className="form-grid">
        <Field label="Available Station" error={errors.station_code?.message}>
          <Controller control={control} name="station_code" render={({field, fieldState}) =>
            <SelectControl aria-label="Available Station" aria-invalid={fieldState.invalid} placeholder="Select a station"
              options={order.stations.map(station => ({value: station.code,
                label: `${station.code} (${station.occupied ? 'Occupied' : 'Available'})`, disabled: station.occupied}))}
              value={field.value} onValueChange={field.onChange} onBlur={field.onBlur} ref={field.ref} />} />
        </Field>
        <Field label="Operator ID *" error={errors.operator_id?.message}><Input placeholder="OP-ENG-04" {...register('operator_id')} /></Field>
      </div>
      <div className="resource-pills">{order.current_execution?.requirements?.map(row =>
        <span key={row.resource_code}>{amount(row.baseline_quantity, row.unit)} {row.name}</span>)}</div>
      <FormError error={mutation.error} />
      <Button type="submit" disabled={mutation.isPending || blocked || !order.stations.some(station => station.code === selected && !station.occupied)}>
        Start Step &amp; Lock Reservation <ArrowRight size={16} />
      </Button>
    </form>
  </section>;
}

function HoldForm({code, cancel}: {code: string; cancel: () => void}) {
  const mutation = useHoldOrder(code);
  const {register, handleSubmit, formState: {errors}} = useForm<z.input<typeof holdOrderSchema>>({resolver: zodResolver(holdOrderSchema)});
  return <form className="form-stack hold-form" onSubmit={handleSubmit(values => mutation.mutate(values))}>
    <Field label="Hold Reason" error={errors.hold_reason?.message}><Textarea rows={2} placeholder="CMM +0.04mm variance" {...register('hold_reason')} /></Field>
    <Field label="Operator ID *" error={errors.operator_id?.message}><Input placeholder="OP-QC-03" {...register('operator_id')} /></Field>
    <FormError error={mutation.error} />
    <div className="form-buttons"><Button variant="outline" onClick={cancel}>Cancel</Button>
      <Button variant="warning" type="submit" disabled={mutation.isPending}>Confirm Quality Hold</Button></div>
  </form>;
}

const inputLabels = {MACHINE: 'Machine Time', LABOR: 'Labor Time', MATERIAL: '', PACKAGING: ''};

export function CompleteStep({order, requirements}: {order: OrderDetail; requirements: Requirement[]}) {
  const [hold, setHold] = useState(false);
  const sequence = order.current_step.sequence_number;
  const final = sequence === 5;
  const mutation = useCompleteStep(order.order_code);
  const {register, handleSubmit, control, formState: {errors}} = useForm<z.input<typeof completeStepSchema>, unknown, z.output<typeof completeStepSchema>>({
    resolver: zodResolver(completeStepSchema),
    defaultValues: {consumptions: requirements.map(row => ({
      resource_code: row.resource_code, actual_quantity: Number(row.reserved_quantity ?? row.baseline_quantity),
    })), operator_id: ''},
  });
  const lots = requirements.filter(row => row.category === 'MATERIAL' || row.category === 'PACKAGING').map(row => row.active_lot_number).filter(Boolean);
  return <section className="action-panel">
    <div className="section-heading"><h3>Log Actual Consumption &amp; Advance</h3>
      <span className="mono text-primary">{final ? 'Final UDI dispatch' : `Step ${sequence} → Step ${sequence + 1}`}</span></div>
    <form className="form-stack" onSubmit={handleSubmit(values => mutation.mutate(values))}>
      <div className="form-grid">
        {requirements.map((row, index) => <Field key={row.resource_code}
          label={`${inputLabels[row.category] || row.name} (${row.unit})${lots.includes(row.active_lot_number) ? ` · ${row.active_lot_number}` : ''}`}
          error={errors.consumptions?.[index]?.actual_quantity?.message}>
          <Input type="hidden" {...register(`consumptions.${index}.resource_code`)} />
          <Input type="number" min="0" step="0.01" {...register(`consumptions.${index}.actual_quantity`)} />
        </Field>)}
        <Field label="Operator ID *" error={errors.operator_id?.message}><Input placeholder="OP-AM-12" {...register('operator_id')} /></Field>
      </div>
      <Field label="" error={errors.qa_verified?.message}>
        <span className="verification">
          <Controller control={control} name="qa_verified" render={({field, fieldState}) =>
            <Checkbox checked={field.value === true} onCheckedChange={checked => field.onChange(checked === true)}
              onBlur={field.onBlur} ref={field.ref} aria-invalid={fieldState.invalid} />} />
          <span>ISO 13485 step verification &amp; batch parameters confirmed{lots.length ? <> for <strong className="mono">{lots.join(', ')}</strong></> : ''}.</span></span>
      </Field>
      <FormError error={mutation.error} />
      <Button type="submit" disabled={mutation.isPending || hold}>
        {final ? 'Confirm Consumption & Generate UDI' : 'Confirm Consumption & Advance'} <ArrowRight size={16} />
      </Button>
    </form>
    <div className="hold-section">{hold ? <HoldForm code={order.order_code} cancel={() => setHold(false)} /> :
      <Button variant="warning" onClick={() => setHold(true)} disabled={mutation.isPending}><CirclePause size={15} />Place on Quality Hold</Button>}</div>
  </section>;
}

function ReworkForm({order, cancel}: {order: OrderDetail; cancel: () => void}) {
  const schema = reworkOrderSchema(order.current_step.sequence_number);
  const mutation = useResolveHold(order.order_code);
  const {register, handleSubmit, control, formState: {errors}} = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema), defaultValues: {target_step_sequence: ''},
  });
  return <form className="form-stack hold-form" onSubmit={handleSubmit(values => mutation.mutate({...values, action: 'REWORK'}))}>
    <Field label="Return to Step" error={errors.target_step_sequence?.message}>
      <Controller control={control} name="target_step_sequence" render={({field, fieldState}) =>
        <SelectControl aria-label="Return to Step" aria-invalid={fieldState.invalid} placeholder="Select an earlier step"
          options={order.progress.filter(step => step.sequence_number < order.current_step.sequence_number)
            .map(step => ({value: String(step.sequence_number), label: `${step.sequence_number}. ${step.name}`}))}
          value={String(field.value)} onValueChange={field.onChange} onBlur={field.onBlur} ref={field.ref} />} />
    </Field>
    <Field label="Rework Instruction" error={errors.rework_note?.message}><Textarea rows={2} {...register('rework_note')} /></Field>
    <Field label="Operator ID *" error={errors.operator_id?.message}><Input placeholder="OP-QC-03" {...register('operator_id')} /></Field>
    <FormError error={mutation.error} />
    <div className="form-buttons"><Button variant="outline" onClick={cancel}>Cancel</Button>
      <Button variant="warning" type="submit" disabled={mutation.isPending}>Confirm Rework</Button></div>
  </form>;
}

export function ResolveHold({order}: {order: OrderDetail}) {
  const [rework, setRework] = useState(false);
  const mutation = useResolveHold(order.order_code);
  const {register, handleSubmit, formState: {errors}} = useForm<z.input<typeof resumeOrderSchema>>({resolver: zodResolver(resumeOrderSchema)});
  const execution = order.current_execution;
  return <section className="action-panel hold-panel">
    <h3>Resolve Quality Hold</h3>
    <div className="notice warning"><CirclePause size={17} />{execution?.hold_reason} · Logged by {execution?.held_by_operator}</div>
    <p className="muted">Station and reservations stay assigned while this order is on hold.</p>
    {rework ? <ReworkForm order={order} cancel={() => setRework(false)} /> :
      <form className="form-stack" onSubmit={handleSubmit(values => mutation.mutate({...values, action: 'RESUME'}))}>
        <Field label="Operator ID *" error={errors.operator_id?.message}><Input placeholder="OP-QC-03" {...register('operator_id')} /></Field>
        <FormError error={mutation.error} />
        <div className="form-buttons">
          <Button type="submit" disabled={mutation.isPending}>Resume Current Step</Button>
          {order.current_step.sequence_number > 1 && <Button variant="warning" disabled={mutation.isPending} onClick={() => setRework(true)}>Send Back to Rework</Button>}
        </div>
      </form>}
  </section>;
}
