import { Select, SelectItem, type SelectProps } from "@heroui/react";

export default function ToolSelect<T>({
  array,
  getKey = (item) => item as string,
  getValue = (item) => item as string,
  getDescription,
  ...props
}: {
  /** 选项数组 */
  array: T[];
  /** 获取选项的值 */
  getKey?: (item: T, index: number) => string;
  /** 获取选项的描述 */
  getValue?: (item: T, index: number) => string;
  /** 获取选项的小字说明，没有就不显示 */
  getDescription?: (item: T, index: number) => string | undefined;
} & Partial<SelectProps>) {
  return (
    <Select
      radius="none"
      labelPlacement="outside"
      disallowEmptySelection={true}
      classNames={{
        label: "text-light-gray text-[0.8rem]",
        trigger: "bg-black-gray h-12 data-[focus-visible=true]:!outline-none",
        value: "font-bold",
        popoverContent: "rounded-none",
        listbox: "rounded-none",
        ...props.classNames,
      }}
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      {...(({ classNames, ...rest }) => rest)(props)}
    >
      {array.map((item, index) => (
        <SelectItem
          key={getKey(item, index)}
          description={getDescription?.(item, index)}
          classNames={{
            base: "rounded-none data-[hover=true]:!bg-ak-deep-blue data-[focus-visible=true]:!outline-none",
          }}
        >
          {getValue(item, index)}
        </SelectItem>
      ))}
    </Select>
  );
}
