'use client';

import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CirclePlus } from 'lucide-react';
import type { z } from 'zod';
import { useEffect } from 'react';
import { useResourceAnalyticsQuery } from '@/services/resource/query/useResourceAnalyticsQuery';
import { useCreateOrderMutation } from '@/services/order/query/orderMutation';
import { useOpenOrder } from '@/hooks/useOpenOrder';
import { createOrderSchema } from './createOrderSchema';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DatePicker } from '@/components/ui/date-picker';
import { SelectControl } from '@/components/ui/select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Overlay } from '@/components/ui/dialog';
import { Field, FormError } from '@/components/ui/forms';
import { QueryMessage } from '@/components/ui/mes';
import { Feasibility } from './Feasibility';
import { cn } from '@/lib/utils';

interface CreateOrderModalProps {
  close: () => void;
}

export function CreateOrderModal({ close }: CreateOrderModalProps) {
  const analytics = useResourceAnalyticsQuery();
  const mutation = useCreateOrderMutation();
  const openOrder = useOpenOrder();
  const {
    register,
    setValue,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<z.infer<typeof createOrderSchema>>({
    resolver: zodResolver(createOrderSchema),
    defaultValues: {
      case_reference: '',
      hospital_code: '',
      implant_category: analytics.data?.implant_options[0]?.code ?? '',
      target_delivery_date: '',
      priority: 'STANDARD',
    },
  });
  const implant = useWatch({ control, name: 'implant_category' });
  const options = analytics.data?.implant_options;
  const implantOptions = (options ?? []).map(({ code, name }) => ({
    value: code,
    label: name,
  }));
  useEffect(() => {
    if (options && !options.some((item) => item.code === implant)) {
      setValue('implant_category', options[0]?.code ?? '');
    }
  }, [implant, options, setValue]);
  const caseReference = useWatch({ control, name: 'case_reference' });
  return (
    <Overlay
      title="Create New Manufacturing Order"
      wide
      close={close}
      description="Use a synthetic case reference. The order enters the CAD queue and shows the materials needed for all five steps."
    >
      <form
        className="p-6 mobile:p-4 grid gap-3.5"
        onSubmit={handleSubmit((values) =>
          mutation.mutate(values, {
            onSuccess: (order) => {
              close();
              openOrder(order.order_code);
            },
          })
        )}
      >
        <div className="form-grid grid gap-[12px_16px] grid-cols-[minmax(0,_1fr)_minmax(0,_1fr)]">
          <Field
            label="Synthetic Case Reference *"
            error={errors.case_reference?.message}
            hint={
              /^CASE-TH-\d{4}$/.test(caseReference) ? (
                <span className="text-success">
                  Valid case reference format
                </span>
              ) : undefined
            }
          >
            <Input placeholder="CASE-TH-4092" {...register('case_reference')} />
          </Field>
          <Field
            label="Surgeon / Hospital Code *"
            error={errors.hospital_code?.message}
            hint="Use the center’s demo code"
          >
            <Input placeholder="BH-NEURO-04" {...register('hospital_code')} />
          </Field>
          <Field
            label="Implant Category *"
            error={errors.implant_category?.message}
          >
            <Controller
              control={control}
              name="implant_category"
              render={({ field, fieldState }) => (
                <SelectControl
                  aria-label="Implant Category"
                  aria-invalid={fieldState.invalid}
                  options={implantOptions}
                  value={field.value}
                  onValueChange={field.onChange}
                  onBlur={field.onBlur}
                  ref={field.ref}
                />
              )}
            />
          </Field>
          <Field
            label="Target Surgical Delivery Date *"
            error={errors.target_delivery_date?.message}
          >
            <Controller
              control={control}
              name="target_delivery_date"
              render={({ field, fieldState }) => (
                <DatePicker
                  label="Target Surgical Delivery Date"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  ref={field.ref}
                  invalid={fieldState.invalid}
                />
              )}
            />
          </Field>
        </div>
        <fieldset>
          <legend>Priority Level</legend>
          <Controller
            control={control}
            name="priority"
            render={({ field }) => (
              <RadioGroup
                aria-label="Priority Level"
                className="form-grid grid gap-[12px_16px] grid-cols-[minmax(0,_1fr)_minmax(0,_1fr)]"
                value={field.value}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
              >
                <label
                  className={cn(
                    'flex items-center gap-2 p-2 border border-line rounded-md font-semibold',
                    "[&:has([data-state='checked'])]:border-medical-cyan [&:has([data-state='checked'])]:bg-[#dceffb]",
                    "[&:has([data-state='checked'])]:text-[#0c4a6e] [&_small]:block [&_small]:text-[#334155]",
                    '[&_small]:text-[12px] [&_small]:font-normal'
                  )}
                >
                  <RadioGroupItem ref={field.ref} value="URGENT" />
                  <span>
                    Urgent Surgery
                    <small>Prioritized at top of step queues</small>
                  </span>
                </label>
                <label
                  className={cn(
                    'flex items-center gap-2 p-2 border border-line rounded-md font-semibold',
                    "[&:has([data-state='checked'])]:border-medical-cyan [&:has([data-state='checked'])]:bg-[#dceffb]",
                    "[&:has([data-state='checked'])]:text-[#0c4a6e] [&_small]:block [&_small]:text-[#334155]",
                    '[&_small]:text-[12px] [&_small]:font-normal'
                  )}
                >
                  <RadioGroupItem value="STANDARD" />
                  <span>
                    Standard Queue<small>Normal FIFO step queue</small>
                  </span>
                </label>
              </RadioGroup>
            )}
          />
        </fieldset>
        {analytics.data ? (
          <Feasibility data={analytics.data} implant={implant} />
        ) : (
          <QueryMessage
            error={analytics.error}
            retry={() => void analytics.refetch()}
          />
        )}
        <FormError error={mutation.error} />
        <div className="[border-top:1px_solid_var(--line)] pt-2 flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending || !implant}>
            <CirclePlus size={17} />
            Create Manufacturing Order
          </Button>
        </div>
      </form>
    </Overlay>
  );
}
