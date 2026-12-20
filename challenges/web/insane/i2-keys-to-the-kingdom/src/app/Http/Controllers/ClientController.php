<?php

namespace App\Http\Controllers;

use Illuminate\Database\Query\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use function Klyuchnitsa\Registry\{clientFormData, clientListData, contactFields, dossierTab, filters, input, validateContact};
use function Klyuchnitsa\Ui\url;

class ClientController extends Controller
{
    private function clients(Request $request): Builder
    {
        return DB::table('clients')->where('user_id', $request->user()->id);
    }

    public function index(Request $request, ?string $id = null)
    {
        return $this->dossier($request, $id);
    }

    private function dossier(Request $request, ?string $id, array $formErrors = [], array $values = [])
    {
        $records = [];
        foreach ($this->clients($request)->get() as $row) {
            $records[$row->id] = (array) $row + ['owner' => $request->user()->name];
        }
        abort_if($id !== null && !isset($records[$id]), 404);
        $data = clientListData($records, $id, $request->query());
        if ($data['selected'] !== null) {
            $data['selected']['history'] = DB::table('client_events')
                ->where('client_id', $data['selected']['id'])->orderBy('id')
                ->get(['date', 'author', 'text'])->map(fn ($event) => (array) $event)->all();
        }
        if ($formErrors) {
            $data['tab'] = 'notes';
        }
        $title = $id === null ? 'Клиенты' : $data['selected']['company'];
        return $this->page('clients', $title, $data + ['errors' => $formErrors, 'values' => $values], $formErrors ? 422 : 200);
    }

    public function form(Request $request, ?string $id = null)
    {
        $values = array_fill_keys(contactFields(), '');
        $values['status'] = 'new';
        if ($id !== null) {
            $row = $this->clients($request)->where('id', $id)->first();
            abort_if($row === null, 404);
            $values = (array) $row;
        }
        $errors = [];
        if ($request->isMethod('post')) {
            $values = [];
            foreach (contactFields() as $field) {
                $values[$field] = input($request->post(), $field);
            }
            $errors = validateContact($values);
            if (!$errors) {
                $creating = $id === null;
                $values['next_contact'] = $values['next_contact'] ?: null;
                $values['updated'] = now()->toDateString();
                $id = DB::transaction(function () use ($request, $values, $id) {
                    if ($id === null) {
                        $id = DB::table('clients')->insertGetId($values + ['user_id' => $request->user()->id, 'notes' => '']);
                        $event = 'Создана карточка клиента.';
                    } else {
                        $this->clients($request)->where('id', $id)->update($values);
                        $event = 'Обновлены данные клиента.';
                    }
                    $this->recordEvent($request, $id, $event);
                    return $id;
                });
                $context = $creating ? ['sort' => 'updated', 'dir' => 'desc'] : filters($request->query()) + ['tab' => dossierTab($request->query())];
                return redirect(url('/clients/' . $id, $context), 303)
                    ->with('flash', $creating ? 'Клиент добавлен. Теперь можно сохранить рабочие заметки.' : 'Изменения сохранены.');
            }
        }
        return $this->page('client-form', $id === null ? 'Новый клиент' : 'Редактирование клиента',
            clientFormData($id, $values, $errors, $request->query()), $errors ? 422 : 200);
    }

    public function notes(Request $request, string $id)
    {
        $notes = input($request->post(), 'notes');
        if (mb_strlen($notes) > 2000) {
            return $this->dossier($request, $id, ['notes' => 'Сократите заметку до 2000 символов.'], compact('notes'));
        }
        DB::transaction(function () use ($request, $id, $notes) {
            $updated = $this->clients($request)->where('id', $id)->update(['notes' => $notes, 'updated' => now()->toDateString()]);
            abort_unless($updated, 404);
            $this->recordEvent($request, $id, 'Сохранены рабочие заметки.');
        });
        return redirect(url('/clients/' . $id, filters($request->query()) + ['tab' => 'notes']), 303)
            ->with('flash', 'Заметки сохранены.');
    }

    private function recordEvent(Request $request, int $id, string $text): void
    {
        DB::table('client_events')->insert([
            'client_id' => $id, 'date' => now()->toDateString(),
            'author' => $request->user()->name, 'text' => $text,
        ]);
    }
}
