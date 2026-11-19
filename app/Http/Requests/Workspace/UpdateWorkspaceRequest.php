<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace;

use App\Rules\ProfilePhoto;
use App\Support\WorkspaceValidation;
use Closure;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Validator as ValidatorFactory;

final class UpdateWorkspaceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return null !== $this->user();
    }

    /**
     * Body or query input only: path parameters are validated by the route's constraints.
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'revision' => ['required', 'integer', 'min:0', 'max:2147483646'],
            'state' => ['required', 'array'],
        ];
    }

    /** @return list<Closure(Validator):void> */
    public function after(): array
    {
        return [function (Validator $validator): void {
            $state = $this->input('state');
            if (is_array($state)) {
                $document = ValidatorFactory::make(['revision' => $this->input('revision'), 'state' => $state], $this->documentRules());
                foreach ($document->errors()->messages() as $key => $messages) {
                    foreach ($messages as $message) {
                        $validator->errors()->add($key, $message);
                    }
                }
                /** @var array<string, mixed> $state */
                WorkspaceValidation::check($state, $validator);
            }
        }];
    }

    /**
     * The versioned client document is validated internally; the API exposes one ledger object.
     *
     * @return array<string, mixed>
     */
    private function documentRules(): array
    {
        $money = ['required', 'integer:strict', 'min:1', 'max:100000000000'];
        $optionalMoney = ['sometimes', 'integer:strict', 'min:0', 'max:100000000000'];
        return [
            'revision' => ['required', 'integer', 'min:0', 'max:2147483646'],
            'state' => ['required', 'array:version,profile,debts,groups,bills,reminders,notifications'],
            'state.version' => ['required', 'integer:strict', 'in:1'],
            'state.profile' => ['required', 'array:name,display_name,email,mobile,avatar,payment_methods,preferences'],
            'state.profile.name' => ['required', 'string', 'max:255'],
            'state.profile.display_name' => ['required', 'string', 'max:80'],
            'state.profile.email' => ['required', 'email', 'max:255'],
            'state.profile.mobile' => ['sometimes', 'nullable', 'string', 'max:30'],
            'state.profile.avatar' => ['bail', 'sometimes', 'nullable', 'string', 'max:' . ProfilePhoto::MAX_DATA_URL_LENGTH, new ProfilePhoto()],
            'state.profile.payment_methods' => ['sometimes', 'array', 'max:20'],
            'state.profile.payment_methods.*' => ['array:type,name,account,qr'],
            'state.profile.payment_methods.*.type' => ['required', 'string', 'max:80'],
            'state.profile.payment_methods.*.name' => ['sometimes', 'string', 'max:100'],
            'state.profile.payment_methods.*.account' => ['sometimes', 'string', 'max:100'],
            'state.profile.payment_methods.*.qr' => ['sometimes', 'string', 'max:800000'],
            'state.profile.preferences' => ['sometimes', 'array:language,reminders,weekly_digest,theme'],
            'state.profile.preferences.language' => ['sometimes', 'in:en,fil'],
            'state.profile.preferences.reminders' => ['sometimes', 'boolean'],
            'state.profile.preferences.weekly_digest' => ['sometimes', 'boolean'],
            'state.profile.preferences.theme' => ['sometimes', 'in:light,dark,system'],
            'state.debts' => ['present', 'array', 'list', 'max:1000'],
            'state.debts.*' => ['array:id,person,description,amount,direction,date,due_date,group_id,bill_id,notes,avatar,status,payments,archived,attachment,history'],
            'state.debts.*.person' => ['required', 'string', 'max:160'],
            'state.debts.*.description' => ['required', 'string', 'max:500'],
            'state.debts.*.amount' => $money,
            'state.debts.*.direction' => ['required', 'in:lent,borrowed'],
            'state.debts.*.date' => ['required', 'date_format:Y-m-d'],
            'state.debts.*.due_date' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'state.debts.*.status' => ['required', 'in:private,pending,acknowledged,disputed,cancelled'],
            'state.debts.*.notes' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'state.debts.*.avatar' => ['sometimes', 'nullable', 'string', 'max:800000'],
            'state.debts.*.archived' => ['sometimes', 'boolean'],
            'state.debts.*.history' => ['sometimes', 'array', 'max:1000'],
            'state.debts.*.history.*' => ['array:date,message'],
            'state.debts.*.history.*.date' => ['required', 'date'],
            'state.debts.*.history.*.message' => ['required', 'string', 'max:2500'],
            'state.debts.*.payments' => ['present', 'array', 'list', 'max:500'],
            'state.debts.*.payments.*' => ['array:id,amount,method,date,reference,status,recorded_by,attachment'],
            'state.debts.*.payments.*.amount' => $money,
            'state.debts.*.payments.*.method' => ['required', 'in:GCash,Maya,Bank Transfer,Bank transfer,Cash,Other'],
            'state.debts.*.payments.*.date' => ['required', 'date_format:Y-m-d'],
            'state.debts.*.payments.*.status' => ['required', 'in:confirmed,submitted,disputed'],
            'state.debts.*.payments.*.reference' => ['sometimes', 'nullable', 'string', 'max:100'],
            'state.debts.*.payments.*.recorded_by' => ['sometimes', 'string', 'max:100'],
            'state.groups' => ['present', 'array', 'list', 'max:100'],
            'state.groups.*' => ['array:id,name,category,description,members,image,goals'],
            'state.groups.*.name' => ['required', 'string', 'max:100'],
            'state.groups.*.category' => ['required', 'string', 'max:60'],
            'state.groups.*.description' => ['present', 'nullable', 'string', 'max:1000'],
            'state.groups.*.members' => ['required', 'array', 'list', 'min:1', 'max:50'],
            'state.groups.*.members.*' => ['required', 'string', 'max:80'],
            'state.groups.*.image' => ['sometimes', 'nullable', 'string', 'max:800000'],
            'state.groups.*.goals' => ['present', 'array', 'list', 'max:100'],
            'state.groups.*.goals.*' => ['array:id,title,target,deadline,contributions'],
            'state.groups.*.goals.*.title' => ['required', 'string', 'max:160'],
            'state.groups.*.goals.*.target' => $money,
            'state.groups.*.goals.*.deadline' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'state.groups.*.goals.*.contributions' => ['present', 'array', 'list', 'max:500'],
            'state.groups.*.goals.*.contributions.*' => ['array:id,person,amount,date,status,reference'],
            'state.groups.*.goals.*.contributions.*.person' => ['required', 'string', 'max:80'],
            'state.groups.*.goals.*.contributions.*.amount' => $money,
            'state.groups.*.goals.*.contributions.*.date' => ['required', 'date_format:Y-m-d'],
            'state.groups.*.goals.*.contributions.*.status' => ['required', 'in:pledged,confirmed'],
            'state.groups.*.goals.*.contributions.*.reference' => ['sometimes', 'nullable', 'string', 'max:100'],
            'state.bills' => ['present', 'array', 'list', 'max:1000'],
            'state.bills.*' => ['array:id,title,date,group_id,notes,amount,participants,mode,custom_amounts,percentages,items,fee,discount,payers,result,attachment'],
            'state.bills.*.title' => ['required', 'string', 'max:180'],
            'state.bills.*.date' => ['required', 'date_format:Y-m-d'],
            'state.bills.*.notes' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'state.bills.*.amount' => $money,
            'state.bills.*.fee' => $optionalMoney,
            'state.bills.*.discount' => $optionalMoney,
            'state.bills.*.mode' => ['required', 'in:equal,custom,percentage,percent,itemized'],
            'state.bills.*.participants' => ['required', 'array', 'list', 'min:1', 'max:50'],
            'state.bills.*.participants.*' => ['required', 'string', 'max:80'],
            'state.bills.*.custom_amounts' => ['sometimes', 'array', 'max:50'],
            'state.bills.*.custom_amounts.*' => ['integer:strict', 'min:0', 'max:100000000000'],
            'state.bills.*.percentages' => ['sometimes', 'array', 'max:50'],
            'state.bills.*.percentages.*' => ['numeric', 'min:0', 'max:100'],
            'state.bills.*.items' => ['sometimes', 'array', 'list', 'max:100'],
            'state.bills.*.items.*' => ['array:id,name,amount,participants'],
            'state.bills.*.items.*.name' => ['required', 'string', 'max:100'],
            'state.bills.*.items.*.amount' => $money,
            'state.bills.*.items.*.participants' => ['required', 'array', 'list', 'max:50'],
            'state.bills.*.items.*.participants.*' => ['required', 'string', 'max:80'],
            'state.bills.*.payers' => ['sometimes', 'array', 'list', 'max:50'],
            'state.bills.*.payers.*' => ['array:person,amount'],
            'state.bills.*.payers.*.person' => ['required', 'string', 'max:80'],
            'state.bills.*.payers.*.amount' => ['required', 'integer:strict', 'min:0', 'max:100000000000'],
            'state.bills.*.result' => ['required', 'array:total,shares,paid,balances,transfers'],
            'state.bills.*.result.total' => $money,
            'state.bills.*.result.shares' => ['required', 'array', 'max:50'],
            'state.bills.*.result.shares.*' => ['required', 'integer:strict', 'min:0', 'max:100000000000'],
            'state.bills.*.result.paid' => ['required', 'array', 'max:50'],
            'state.bills.*.result.paid.*' => ['required', 'integer:strict', 'min:0', 'max:100000000000'],
            'state.bills.*.result.balances' => ['required', 'array', 'max:50'],
            'state.bills.*.result.balances.*' => ['required', 'integer:strict', 'min:-100000000000', 'max:100000000000'],
            'state.bills.*.result.transfers' => ['present', 'array', 'list', 'max:100'],
            'state.bills.*.result.transfers.*' => ['array:from,to,amount'],
            'state.bills.*.result.transfers.*.from' => ['required', 'string', 'max:80'],
            'state.bills.*.result.transfers.*.to' => ['required', 'string', 'max:80'],
            'state.bills.*.result.transfers.*.amount' => $money,
            'state.reminders' => ['present', 'array', 'list', 'max:1000'],
            'state.reminders.*' => ['array:id,debt_id,person,title,message,date,status,channel,sent_at,account'],
            'state.reminders.*.person' => ['required', 'string', 'max:80'],
            'state.reminders.*.title' => ['required', 'string', 'max:180'],
            'state.reminders.*.message' => ['sometimes', 'string', 'max:2000'],
            'state.reminders.*.date' => ['required', 'date_format:Y-m-d'],
            'state.reminders.*.status' => ['required', 'in:scheduled,sent,cancelled'],
            'state.reminders.*.channel' => ['required', 'in:in-app'],
            'state.reminders.*.sent_at' => ['sometimes', 'date'],
            'state.reminders.*.account' => ['sometimes', 'array:recipient_id,username,shared_debt_id,request_id,notification_id', 'required_array_keys:recipient_id,username,shared_debt_id,request_id'],
            'state.reminders.*.account.recipient_id' => ['required_with:state.reminders.*.account', 'ulid'],
            'state.reminders.*.account.username' => ['required_with:state.reminders.*.account', 'string', 'max:30'],
            'state.reminders.*.account.shared_debt_id' => ['required_with:state.reminders.*.account', 'ulid'],
            'state.reminders.*.account.request_id' => ['required_with:state.reminders.*.account', 'uuid'],
            'state.reminders.*.account.notification_id' => ['sometimes', 'ulid'],
            'state.notifications' => ['present', 'array', 'list', 'max:500'],
            'state.notifications.*' => ['array:id,title,message,date,read,type,debt_id,group_id'],
            'state.notifications.*.title' => ['required', 'string', 'max:180'],
            'state.notifications.*.message' => ['required', 'string', 'max:2000'],
            'state.notifications.*.date' => ['required', 'date'],
            'state.notifications.*.read' => ['required', 'boolean'],
            'state.notifications.*.type' => ['required', 'in:debt,payment,group,reminder,system'],
            ...$this->identifierRules(),
        ];
    }

    /** @return array<string, list<string>> */
    private function identifierRules(): array
    {
        $rules = [];
        foreach (['state.debts.*.id', 'state.debts.*.payments.*.id', 'state.groups.*.id', 'state.groups.*.goals.*.id', 'state.groups.*.goals.*.contributions.*.id', 'state.bills.*.id', 'state.reminders.*.id', 'state.notifications.*.id'] as $key) {
            $rules[$key] = ['required', 'string', 'max:100', 'regex:/\A[a-zA-Z0-9_-]+\z/'];
        }
        foreach (['state.debts.*.group_id', 'state.debts.*.bill_id', 'state.bills.*.group_id', 'state.reminders.*.debt_id', 'state.notifications.*.debt_id', 'state.notifications.*.group_id'] as $key) {
            $rules[$key] = ['sometimes', 'nullable', 'string', 'max:100'];
        }
        foreach (['state.debts.*.attachment', 'state.debts.*.payments.*.attachment', 'state.bills.*.attachment'] as $key) {
            $rules[$key] = ['sometimes', 'array:name,data'];
            $rules[$key . '.name'] = ['required_with:' . $key, 'string', 'max:160'];
            $rules[$key . '.data'] = ['required_with:' . $key, 'string', 'max:850000', 'regex:/\Adata:(image\/(jpeg|png|webp)|application\/pdf);base64,[A-Za-z0-9+\/=]+\z/'];
        }
        return $rules;
    }
}
