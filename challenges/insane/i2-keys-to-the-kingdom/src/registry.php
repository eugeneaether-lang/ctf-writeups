<?php

namespace Klyuchnitsa\Registry;

use function Klyuchnitsa\Ui\url;

function dossierTab(array $query)
{
    $tab = input($query, 'tab', 'contacts');
    return in_array($tab, ['contacts', 'history', 'notes'], true) ? $tab : 'contacts';
}

function contactFields()
{
    return ['company', 'contact', 'email', 'status', 'industry', 'city', 'position', 'phone', 'next_contact', 'next_action'];
}

function input(array $source, $key, $default = '')
{
    return isset($source[$key]) && is_string($source[$key]) ? trim($source[$key]) : $default;
}

function filters(array $query)
{
    $status = input($query, 'status', 'all');
    $sort = input($query, 'sort', 'updated');
    $direction = input($query, 'dir', 'desc');
    return [
        'q' => mb_substr(input($query, 'q'), 0, 100),
        'status' => in_array($status, ['all', 'active', 'new', 'archived'], true) ? $status : 'all',
        'sort' => in_array($sort, ['company', 'contact', 'status', 'updated'], true) ? $sort : 'updated',
        'dir' => in_array($direction, ['asc', 'desc'], true) ? $direction : 'desc',
        'page' => max(1, min(1000, (int) input($query, 'page', '1'))),
    ];
}

function clientListData(array $records, $selectedId, array $queryParams)
{
    $filters = filters($queryParams);
    $all = array_values($records);
    $counts = ['all' => count($all), 'active' => 0, 'new' => 0, 'archived' => 0];
    foreach ($all as $client) { $counts[$client['status']]++; }
    $query = mb_strtolower($filters['q']);
    $matching = array_values(array_filter($all, function ($client) use ($filters, $query) {
        return ($filters['status'] === 'all' || $client['status'] === $filters['status']) &&
            ($query === '' || mb_strpos(mb_strtolower($client['company'] . ' ' . $client['contact'] . ' ' . $client['email']), $query) !== false);
    }));
    usort($matching, function ($a, $b) use ($filters) {
        $comparison = strcmp(mb_strtolower($a[$filters['sort']]), mb_strtolower($b[$filters['sort']]));
        if ($comparison === 0) { $comparison = $a['id'] - $b['id']; }
        return $filters['dir'] === 'asc' ? $comparison : -$comparison;
    });
    $resultCount = count($matching);
    $pageCount = max(1, (int) ceil($resultCount / 8));
    $filters['page'] = min($filters['page'], $pageCount);
    $offset = ($filters['page'] - 1) * 8;
    $clients = array_slice($matching, $offset, 8);
    $selected = $selectedId !== null ? $records[$selectedId] : (isset($clients[0]) ? $clients[0] : null);
    $tab = dossierTab($queryParams);
    return [
        'clients' => $clients, 'selected' => $selected, 'filters' => $filters,
        'standalone' => $selectedId !== null, 'tab' => $tab,
        'totalCount' => count($all), 'counts' => $counts, 'resultCount' => $resultCount,
        'pageCount' => $pageCount, 'rangeStart' => $resultCount ? $offset + 1 : 0,
        'rangeEnd' => min($offset + 8, $resultCount),
    ];
}

function clientFormData($id, array $values, array $errors, array $queryParams)
{
    $filters = filters($queryParams);
    $tab = dossierTab($queryParams);
    return [
        'editing' => $id !== null, 'values' => $values + ['id' => $id], 'errors' => $errors, 'filters' => $filters,
        'formAction' => url($id !== null ? '/clients/' . $id . '/edit' : '/clients/new', array_merge($filters, ['tab' => $tab])),
        'backUrl' => url($id !== null ? '/clients/' . $id : '/clients', array_merge($filters, $id !== null ? ['tab' => $tab] : [])),
    ];
}

function validateContact(array $values)
{
    $errors = [];
    foreach (['company' => 'Укажите название компании.', 'contact' => 'Укажите имя контактного лица.', 'email' => 'Укажите электронную почту.'] as $name => $message) {
        if ($values[$name] === '') { $errors[$name] = $message; }
    }
    foreach (['company' => 120, 'contact' => 100, 'industry' => 80, 'city' => 80, 'position' => 80, 'email' => 254, 'phone' => 40, 'next_action' => 200] as $name => $limit) {
        if (mb_strlen($values[$name]) > $limit) { $errors[$name] = 'Сократите значение до ' . $limit . ' символов.'; }
    }
    if ($values['email'] !== '' && !filter_var($values['email'], FILTER_VALIDATE_EMAIL)) { $errors['email'] = 'Введите почту в формате name@example.com.'; }
    if (!in_array($values['status'], ['new', 'active', 'archived'], true)) { $errors['status'] = 'Выберите статус клиента.'; }
    $date = $values['next_contact'];
    if ($date !== '') {
        $parsed = preg_match('/^\d{4}-\d{2}-\d{2}$/D', $date)
            ? \DateTimeImmutable::createFromFormat('!Y-m-d', $date) : false;
        if (!$parsed || $parsed->format('Y-m-d') !== $date || $date < '2000-01-01' || $date > '2099-12-31') {
            $errors['next_contact'] = 'Укажите дату с 2000 по 2099 год.';
        }
    }
    return $errors;
}
